/**
 * Measures the peak resident memory of a command and every process it starts. A sampler
 * reads `ps` every 20 ms and sums the resident set of the process tree rooted at the
 * command, so a CLI that forks compiler or evaluator children is charged for all of them.
 * The command runs to completion; its exit code is returned rather than thrown, because
 * the benchmark records memory even for a check that reports diagnostics.
 *
 * The sampler is an interval timer, not a loop awaiting `Bun.sleep`: under Bun 1.3.10 such a
 * loop, which calls `spawnSync` every 20 ms, sometimes stopped waking for 150 to 340 seconds
 * while other timers kept firing, which stretched the recorded duration of `relkit check` and
 * could stop the sampling early (meet-1-0-criteria evidence/report.md, 2.2). The longest gap
 * between two samples is recorded so a report shows that sampling never paused.
 */
import type { MemoryMeasurement } from "./benchmark.types.js";

/** Command lines of `tsc` and `tsgo`, as JavaScript launchers and as native executables. */
const COMPILER = /[/\\](?:tsc|tsgo)(?:\.js|\.exe)?(?: |$)/u;

/** Milliseconds between process-table samples. */
const SAMPLE_INTERVAL_MS = 20;

/**
 * Runs one command and samples its process tree until it exits.
 * @param command - Executable and arguments.
 * @param cwd - Working directory.
 * @param environment - Complete child environment.
 * @returns Peak summed resident bytes, wall duration and exit code.
 */
export async function measurePeakMemory(
  command: readonly string[],
  cwd: string,
  environment: Readonly<Record<string, string | undefined>>,
): Promise<MemoryMeasurement> {
  const startedAt = performance.now();
  const child = Bun.spawn([...command], {
    cwd,
    env: environment,
    stdin: "ignore",
    stdout: "ignore",
    stderr: "pipe",
  });
  let peakBytes = 0;
  let samples = 0;
  let compilerSamples = 0;
  let overlapSamples = 0;
  let previous: TreeSample | undefined;
  let lastSampleAt = startedAt;
  let longestGapMs = 0;
  const sample = (): void => {
    const now = performance.now();
    longestGapMs = Math.max(longestGapMs, now - lastSampleAt);
    lastSampleAt = now;
    samples += 1;
    const tree = sampleTree(child.pid);
    peakBytes = Math.max(peakBytes, tree.bytes);
    if (tree.compiler.length > 0) compilerSamples += 1;
    if (overlaps(previous, tree)) overlapSamples += 1;
    previous = tree;
  };
  sample();
  const sampler = setInterval(sample, SAMPLE_INTERVAL_MS);
  const exitCode = await child.exited.finally(() => clearInterval(sampler));
  const durationMs = performance.now() - startedAt;
  const stderr = await new Response(child.stderr).text();
  if (exitCode !== 0 && process.env.RELKIT_BENCHMARK_VERBOSE === "1")
    console.error(`${command.join(" ")} exited ${exitCode}: ${stderr.slice(-2_000)}`);
  return {
    peakBytes,
    durationMs,
    exitCode,
    samples,
    longestGapMs,
    compilerSamples,
    overlapSamples,
  };
}

/** One sample of a process tree. */
export interface TreeSample {
  /** Summed resident bytes; zero once the root has exited. */
  readonly bytes: number;
  /** Processes of a compiler below the root. */
  readonly compiler: readonly number[];
  /** Processes below the root that are not a compiler's. */
  readonly others: readonly number[];
}

/**
 * Tells whether a compiler and another process were alive together. `ps` does not read the table
 * at one instant, so one sample can show a process that has exited beside one that started after
 * it; two processes that are both in two samples were alive together between them.
 * @param previous - Sample before.
 * @param current - This sample.
 * @returns True when the same compiler and the same other process are in both.
 */
export function overlaps(previous: TreeSample | undefined, current: TreeSample): boolean {
  const stayed = (kind: "compiler" | "others") =>
    current[kind].some((pid) => previous?.[kind].includes(pid) === true);
  return stayed("compiler") && stayed("others");
}

/**
 * Samples a process and its descendants.
 * @param root - Root process ID.
 * @returns Their memory, and whether the compiler shares it with another process.
 */
export function sampleTree(root: number): TreeSample {
  return summarizeTree(
    root,
    Bun.spawnSync(["ps", "-A", "-ww", "-o", "pid=,ppid=,rss=,stat=,args="]).stdout.toString(),
  );
}

/**
 * Reads one process tree from a process table.
 * @param root - Root process ID.
 * @param table - Rows of process, parent, resident KiB, state and command line.
 * @returns The tree's sample; exited processes that were not collected yet do not count.
 */
export function summarizeTree(root: number, table: string): TreeSample {
  const children = new Map<number, number[]>();
  const rows = new Map<number, { readonly bytes: number; readonly args: string }>();
  for (const line of table.split("\n")) {
    const row = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s*(.*)$/u.exec(line);
    if (row === null || row[4]!.startsWith("Z")) continue;
    // An exiting process that has released its memory has no command line left, only `[name]`.
    if (row[3] === "0" && row[5]!.startsWith("[")) continue;
    const [pid, parent] = [Number(row[1]), Number(row[2])];
    rows.set(pid, { bytes: Number(row[3]) * 1_024, args: row[5]! });
    children.set(parent, [...(children.get(parent) ?? []), pid]);
  }
  let bytes = 0;
  const compiler: number[] = [];
  const others: number[] = [];
  const pending = [root];
  const seen = new Set<number>();
  while (pending.length > 0) {
    const pid = pending.pop()!;
    const row = rows.get(pid);
    if (seen.has(pid) || row === undefined) continue;
    seen.add(pid);
    bytes += row.bytes;
    if (pid !== root) {
      (COMPILER.test(row.args) ? compiler : others).push(pid);
    }
    pending.push(...(children.get(pid) ?? []));
  }
  return { bytes, compiler, others };
}
