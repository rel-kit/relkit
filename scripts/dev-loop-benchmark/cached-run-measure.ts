/**
 * Measures one cached `relkit dev` start or one `relkit check` on a generated application,
 * with `--timings=json`: the wall time from spawn, the CLI's own total, and its stage lines.
 * A start runs until the first response of a route carries an expected revision, then the
 * process group is stopped. The edits it is measured after are made with `editHandlers`.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { functionFile, functionSource } from "./app-generator.js";
import { collect, freePort, stopGroup, waitForBody } from "./reload-measure.js";
import type { BenchmarkApp } from "./benchmark.types.js";

/** One stage line of a `--timings=json` report. */
export interface TimedStage {
  readonly name: string;
  readonly label: string;
  readonly duration: number;
  readonly depth: number;
  readonly detail?: string;
}

/** One measured command. */
export interface CachedRun {
  /** Spawn to the first correct response (start) or to exit (check). */
  readonly wallMs: number;
  /** The CLI's total: its process start to readiness or exit. */
  readonly totalMs: number;
  readonly stages: readonly TimedStage[];
}

/** Options of one measured command. */
export interface CachedRunOptions {
  /** Path of the built CLI entry. */
  readonly cli: string;
  /** Extra arguments, such as `--no-cache`. */
  readonly extraArguments?: readonly string[];
  readonly deadlineMs?: number;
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
 * @returns Total and stages.
 * @throws When no document was printed.
 */
export function parseTimings(text: string): Omit<CachedRun, "wallMs"> {
  const line = text.split("\n").find((candidate) => candidate.startsWith('{"timings"'));
  if (line === undefined) throw new Error(`No --timings=json report.\n${text.slice(-4_000)}`);
  const { timings } = JSON.parse(line) as {
    timings: { total: number; stages: readonly TimedStage[] };
  };
  return { totalMs: timings.total, stages: timings.stages };
}

/**
 * Starts `relkit dev` until a route serves the expected revision, then stops it.
 * @param app - Generated application.
 * @param probe - Function number whose route is polled, and the revision it must return.
 * @param options - CLI and arguments.
 * @returns The measured start.
 */
export async function measureDevStart(
  app: BenchmarkApp,
  probe: { readonly function: number; readonly revision: string },
  options: CachedRunOptions,
): Promise<CachedRun> {
  const port = await freePort();
  const startedAt = performance.now();
  const child = Bun.spawn(
    [process.execPath, options.cli, "dev", "--timings=json", ...(options.extraArguments ?? [])],
    {
      cwd: app.root,
      env: { ...process.env, PORT: String(port), NO_COLOR: "1", RELKIT_INSPECTOR_PORT: undefined },
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      detached: true,
    },
  );
  const output = collect(child);
  try {
    const url = `http://127.0.0.1:${port}/f${probe.function}`;
    const expected = `f${probe.function} ${probe.revision}`;
    await waitForBody(url, expected, options.deadlineMs ?? 120_000, output);
    const wallMs = performance.now() - startedAt;
    const deadline = performance.now() + 10_000;
    while (!output().includes('{"timings"') && performance.now() < deadline) await Bun.sleep(5);
    return { wallMs, ...parseTimings(output()) };
  } finally {
    await stopGroup(child);
  }
}

/**
 * Runs `relkit check` to its exit.
 * @param app - Generated application.
 * @param options - CLI and arguments.
 * @returns The measured check.
 * @throws When the check fails.
 */
export async function measureCheck(
  app: BenchmarkApp,
  options: CachedRunOptions,
): Promise<CachedRun> {
  const startedAt = performance.now();
  const child = Bun.spawn(
    [process.execPath, options.cli, "check", "--timings=json", ...(options.extraArguments ?? [])],
    { cwd: app.root, env: { ...process.env, NO_COLOR: "1" }, stdout: "pipe", stderr: "pipe" },
  );
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  const wallMs = performance.now() - startedAt;
  if (exitCode !== 0) throw new Error(`relkit check exited ${exitCode}.\n${stdout}\n${stderr}`);
  return { wallMs, ...parseTimings(stderr) };
}

/**
 * Sums the durations of every stage with one of the given operation names.
 * @param run - Measured command.
 * @param names - Operation names, such as `project.evaluate`.
 * @returns Milliseconds.
 */
export function stageSum(run: CachedRun, names: readonly string[]): number {
  return run.stages
    .filter((stage) => names.includes(stage.name))
    .reduce((sum, stage) => sum + stage.duration, 0);
}
