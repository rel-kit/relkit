/**
 * Measures the start and build cases of the development-loop specification (design D16 of
 * `fast-start-and-build`) on one project, a generated application or the commerce example: `relkit dev` to its first correct response and
 * `relkit build` to its exit, each with an empty cache, with nothing changed since the last run,
 * and with three handler files changed; and `relkit check` with nothing changed, which is
 * published without a budget. The cases run one at a time in that order, each after the one
 * that fills the cache it reads. The cache is emptied by removing `.relkit/cache`, which is what
 * `relkit cache clear` does, so a release without that command is measured the same way.
 */
import { rmSync } from "node:fs";
import { join } from "node:path";
import {
  editHandlers,
  measureCommand,
  measureDevStart,
  spreadFunctions,
  type CachedRunOptions,
  type FinishedCommand,
} from "./cached-run-measure.js";
import { CHANGED_FILES } from "./start-build-cases.js";
import type { BenchmarkApp, StartBuildMeasurement, TimedCommand } from "./benchmark.types.js";

/** What `relkit build` prints when nothing changed. */
const BUILD_UP_TO_DATE = "Build is up to date";

/** What `relkit check` prints when its result came from the cache. */
const CHECK_CACHE_HIT = "cache  hit";

/**
 * Tells whether a start reused the cache, from its `cache.outcome` stage.
 * @param start - Timed start; a release without `--timings` has no stages.
 * @returns True when the stage says `hit`.
 */
export function startReused(start: TimedCommand): boolean {
  return (
    start.stages?.some((stage) => stage.name === "cache.outcome" && stage.detail === "hit") ?? false
  );
}

/**
 * Removes the project's cache, as `relkit cache clear` does.
 * @param root - Project root.
 */
function clearCache(root: string): void {
  rmSync(join(root, ".relkit/cache"), { recursive: true, force: true });
}

/** A project the cases run on, and how to change three of its files. */
export interface StartBuildProject {
  readonly root: string;
  /**
   * Writes the changed files with a revision; `v0` is the project's own state.
   * @param revision - `v0`, `s1` before the changed start, `b1` before the changed build.
   */
  readonly edit: (revision: string) => void;
  /**
   * Names the route a start polls and the text its first correct response carries.
   * @param revision - Revision the files were last written with.
   */
  readonly probe: (revision: string) => { readonly route: string; readonly expected: string };
}

/**
 * Describes a generated application: three handlers spread over it change, and the first of
 * them is polled for the revision it returns.
 * @param app - Generated application whose handlers return `v0`.
 * @returns The project.
 */
export function generatedProject(app: BenchmarkApp): StartBuildProject {
  const changed = spreadFunctions(app, CHANGED_FILES);
  const probe = changed[0] ?? 0;
  return {
    root: app.root,
    edit: (revision) => editHandlers(app, changed, revision),
    probe: (revision) => ({ route: `/f${probe}`, expected: `f${probe} ${revision}` }),
  };
}

/**
 * Measures every start, build and check case on a project. The changed files are written back
 * to revision `v0` afterwards, also on failure.
 * @param project - Project, at revision `v0`.
 * @param options - CLI to run.
 * @returns One timed command per case, and whether the unchanged start, build and check reused work.
 */
export async function measureStartAndBuild(
  project: StartBuildProject,
  options: CachedRunOptions,
): Promise<StartBuildMeasurement> {
  const { root } = project;
  const start = (revision: string) => measureDevStart(root, project.probe(revision), options);
  try {
    project.edit("v0");
    clearCache(root);
    const startEmpty = await start("v0");
    const startUnchanged = await start("v0");
    project.edit("s1");
    const startChanged = await start("s1");
    clearCache(root);
    const buildEmpty = await measureCommand(root, "build", options);
    const buildUnchanged = await measureCommand(root, "build", options);
    project.edit("b1");
    const buildChanged = await measureCommand(root, "build", options);
    await measureCommand(root, "check", options);
    const checkUnchanged = await measureCommand(root, "check", options);
    return {
      cases: {
        startUnchanged,
        startChanged,
        startEmpty,
        buildUnchanged: withoutOutput(buildUnchanged),
        buildChanged: withoutOutput(buildChanged),
        buildEmpty: withoutOutput(buildEmpty),
        checkUnchanged: withoutOutput(checkUnchanged),
      },
      startReused: startReused(startUnchanged),
      buildReused: buildUnchanged.stdout.includes(BUILD_UP_TO_DATE),
      checkReused: checkUnchanged.stdout.includes(CHECK_CACHE_HIT),
    };
  } finally {
    project.edit("v0");
  }
}

/**
 * Drops what a command printed, keeping its times.
 * @param command - Finished build or check.
 * @returns The timed command.
 */
function withoutOutput({ stdout: _stdout, ...timed }: FinishedCommand): TimedCommand {
  return timed;
}
