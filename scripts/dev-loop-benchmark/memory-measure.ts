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
  let lastSampleAt = startedAt;
  let longestGapMs = 0;
  const sample = (): void => {
    const now = performance.now();
    longestGapMs = Math.max(longestGapMs, now - lastSampleAt);
    lastSampleAt = now;
    samples += 1;
    peakBytes = Math.max(peakBytes, treeResidentBytes(child.pid));
  };
  sample();
  const sampler = setInterval(sample, SAMPLE_INTERVAL_MS);
  const exitCode = await child.exited.finally(() => clearInterval(sampler));
  const durationMs = performance.now() - startedAt;
  const stderr = await new Response(child.stderr).text();
  if (exitCode !== 0 && process.env.RELKIT_BENCHMARK_VERBOSE === "1")
    console.error(`${command.join(" ")} exited ${exitCode}: ${stderr.slice(-2_000)}`);
  return { peakBytes, durationMs, exitCode, samples, longestGapMs };
}

/**
 * Sums the resident set of a process and its descendants.
 * @param root - Root process ID.
 * @returns Bytes; zero once the root has exited.
 */
export function treeResidentBytes(root: number): number {
  const table = Bun.spawnSync(["ps", "-A", "-o", "pid=,ppid=,rss="]).stdout.toString();
  const children = new Map<number, number[]>();
  const resident = new Map<number, number>();
  for (const line of table.split("\n")) {
    const [pid, ppid, rss] = line.trim().split(/\s+/u).map(Number);
    if (pid === undefined || ppid === undefined || rss === undefined || Number.isNaN(rss)) continue;
    resident.set(pid, rss * 1_024);
    children.set(ppid, [...(children.get(ppid) ?? []), pid]);
  }
  let total = 0;
  const pending = [root];
  const seen = new Set<number>();
  while (pending.length > 0) {
    const pid = pending.pop()!;
    if (seen.has(pid)) continue;
    seen.add(pid);
    total += resident.get(pid) ?? 0;
    pending.push(...(children.get(pid) ?? []));
  }
  return total;
}
