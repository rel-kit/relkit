/**
 * Runs one `relkit dev` start, `relkit build` or `relkit check` on a project and times it from
 * spawn: a start until a route's first response carries an expected text, then the process group
 * is stopped; a build or check until it exits 0. A CLI that has `--timings` gets
 * `--timings=json`, and its total and top-level stages are kept beside the wall time; an older
 * release, measured beside the checkout, is timed by the wall clock only. The edits a run is
 * measured after are made with `editHandlers`.
 */
import { existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { functionFile, functionSource } from "./app-generator.js";
import { collect, freePort, stopGroup, waitForBody } from "./reload-measure.js";
import type { BenchmarkApp, TimedCommand, TimedStage } from "./benchmark.types.js";

/** Deepest stage kept in a report: the top-level stages and the ones directly under them. */
const KEPT_STAGE_DEPTH = 1;

/** Options of one measured command. */
export interface CachedRunOptions {
  /** Path of the built CLI entry. */
  readonly cli: string;
  /** Extra arguments, such as `--no-cache`. */
  readonly extraArguments?: readonly string[];
  readonly deadlineMs?: number;
}

/** A finished build or check, with what it printed. */
export interface FinishedCommand extends TimedCommand {
  readonly stdout: string;
}

/**
 * Tells whether a CLI build accepts `--timings=json`.
 * @param cli - Path of the built CLI entry.
 * @returns True for a CLI with the timings collector.
 */
export function supportsTimings(cli: string): boolean {
  return existsSync(join(dirname(cli), "timings"));
}

/**
 * Picks `count` handler files spread over the application: the first, the middle and the last.
 * @param app - Generated application.
 * @param count - Number of handlers.
 * @returns Function numbers.
 */
export function spreadFunctions(app: BenchmarkApp, count: number): number[] {
  if (count <= 1) return [0];
  return Array.from({ length: count }, (_, step) =>
    Math.round((step * (app.functions - 1)) / (count - 1)),
  );
}

/**
 * Rewrites handlers so each returns a new revision.
 * @param app - Generated application.
 * @param functions - Function numbers to rewrite.
 * @param revision - Text the handlers return.
 */
export function editHandlers(app: BenchmarkApp, functions: readonly number[], revision: string) {
  for (const index of functions)
    writeFileSync(join(app.root, functionFile(index)), functionSource(index, revision));
}

/**
 * Reads the `--timings=json` document from a command's standard error.
 * @param text - Standard error.
 * @returns Total and the stages down to the kept depth.
 * @throws When no document was printed.
 */
export function parseTimings(text: string): Required<Omit<TimedCommand, "wallMs">> {
  const line = text.split("\n").find((candidate) => candidate.startsWith('{"timings"'));
  if (line === undefined) throw new Error(`No --timings=json report.\n${text.slice(-4_000)}`);
  const { timings } = JSON.parse(line) as {
    timings: { total: number; stages: readonly TimedStage[] };
  };
  const stages = timings.stages
    .filter((stage) => stage.depth <= KEPT_STAGE_DEPTH)
    .map(({ name, label, duration, depth, detail }) => ({
      name,
      label,
      duration,
      depth,
      ...(detail === undefined ? {} : { detail }),
    }));
  return { totalMs: timings.total, stages };
}

/**
 * Starts `relkit dev` until a route serves the expected revision, then stops it.
 * @param root - Project root.
 * @param probe - Route to poll and the text its body must contain.
 * @param options - CLI and arguments.
 * @returns Spawn to the first correct body, with the CLI's timings when it has them.
 */
export async function measureDevStart(
  root: string,
  probe: { readonly route: string; readonly expected: string },
  options: CachedRunOptions,
): Promise<TimedCommand> {
  const timed = supportsTimings(options.cli);
  const port = await freePort();
  const startedAt = performance.now();
  const child = Bun.spawn(
    [
      process.execPath,
      options.cli,
      "dev",
      ...(timed ? ["--timings=json"] : []),
      ...(options.extraArguments ?? []),
    ],
    {
      cwd: root,
      env: { ...process.env, PORT: String(port), NO_COLOR: "1", RELKIT_INSPECTOR_PORT: undefined },
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      detached: true,
    },
  );
  const output = collect(child);
  try {
    const url = `http://127.0.0.1:${port}${probe.route}`;
    await waitForBody(url, probe.expected, options.deadlineMs ?? 120_000, output);
    const wallMs = performance.now() - startedAt;
    if (!timed) return { wallMs };
    const deadline = performance.now() + 10_000;
    while (!output().includes('{"timings"') && performance.now() < deadline) await Bun.sleep(5);
    return { wallMs, ...parseTimings(output()) };
  } finally {
    await stopGroup(child);
  }
}

/**
 * Runs `relkit build` or `relkit check` to its exit, or stops its process group at the deadline
 * (five minutes unless `deadlineMs` says otherwise).
 * @param root - Project root.
 * @param command - The command.
 * @param options - CLI, arguments and deadline.
 * @returns Spawn to exit, standard output, and the CLI's timings when it has them.
 * @throws When the command fails or misses the deadline.
 */
export async function measureCommand(
  root: string,
  command: "build" | "check",
  options: CachedRunOptions,
): Promise<FinishedCommand> {
  const timed = supportsTimings(options.cli);
  const startedAt = performance.now();
  const child = Bun.spawn(
    [
      process.execPath,
      options.cli,
      command,
      ...(timed ? ["--timings=json"] : []),
      ...(options.extraArguments ?? []),
    ],
    {
      cwd: root,
      env: { ...process.env, NO_COLOR: "1" },
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      detached: true,
    },
  );
  const deadlineMs = options.deadlineMs ?? 300_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<"expired">((resolve) => {
    timer = setTimeout(() => resolve("expired"), deadlineMs);
  });
  const finished = Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  const outcome = await Promise.race([finished, expired]).finally(() => clearTimeout(timer));
  if (outcome === "expired") {
    await stopGroup(child);
    throw new Error(`relkit ${command} did not exit within ${deadlineMs} ms.`);
  }
  const [stdout, stderr, exitCode] = outcome;
  const wallMs = performance.now() - startedAt;
  if (exitCode !== 0)
    throw new Error(`relkit ${command} exited ${exitCode}.\n${stdout}\n${stderr}`);
  return { wallMs, stdout, ...(timed ? parseTimings(stderr) : {}) };
}

/**
 * Sums the durations of every stage with one of the given operation names.
 * @param run - Measured command.
 * @param names - Operation names, such as `project.evaluate`.
 * @returns Milliseconds.
 */
export function stageSum(run: TimedCommand, names: readonly string[]): number {
  return (run.stages ?? [])
    .filter((stage) => names.includes(stage.name))
    .reduce((sum, stage) => sum + stage.duration, 0);
}
