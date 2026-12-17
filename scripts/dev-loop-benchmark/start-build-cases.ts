/**
 * Names the start, build and check cases of the development-loop specification (design D16 of
 * `fast-start-and-build`), formats one size's times, and judges whether a checkout's unchanged
 * cases reused the cache. Pure: the harness that measures them is `start-build-measure.ts`.
 */
import type { SizeMeasurement, StartBuildMeasurement } from "./benchmark.types.js";

/** Every case, in the order the page shows them. */
export const START_BUILD_CASES = Object.freeze([
  "startUnchanged",
  "startChanged",
  "startEmpty",
  "buildUnchanged",
  "buildChanged",
  "buildEmpty",
  "checkUnchanged",
] as const);

/** Handler files changed for the "three files changed" cases. */
export const CHANGED_FILES = 3;

/**
 * Formats one size's start, build and check times for the console and the budget check.
 * @param measured - Start, build and check times.
 * @returns One clause, wall times in milliseconds.
 */
export function startBuildLine(measured: StartBuildMeasurement): string {
  const ms = (name: (typeof START_BUILD_CASES)[number]) => measured.cases[name].wallMs.toFixed(0);
  return (
    `start ${ms("startUnchanged")} ms unchanged${measured.startReused ? " (cache hit)" : ""}, ${ms("startChanged")} ms with ${CHANGED_FILES} changed, ${ms("startEmpty")} ms empty; ` +
    `build ${ms("buildUnchanged")}${measured.buildReused ? " (up to date)" : ""}, ${ms("buildChanged")}, ${ms("buildEmpty")} ms; ` +
    `check unchanged ${ms("checkUnchanged")} ms${measured.checkReused ? " (cache hit)" : ""}`
  );
}

/** Each unchanged case, and the flag that says it reused the cache. */
const REUSE = [
  ["dev", "startReused"],
  ["build", "buildReused"],
  ["check", "checkReused"],
] as const;

/**
 * Judges a checkout's start, build and check times: every size has them, and each unchanged
 * case reused the cache, so a regression that misses the cache never passes as a full run. A
 * previous release is not judged on them: v1.3.1 has no cache.
 * @param sizes - One run's measurements.
 * @returns One sentence per size without the times or per unchanged case that missed the cache.
 */
export function startBuildProblems(sizes: readonly SizeMeasurement[]): string[] {
  const missing = sizes
    .filter((size) => size.startBuild === undefined)
    .map((size) => `Start and build: ${size.functions} functions: no start and build times.`);
  const missed = sizes.flatMap(({ functions, startBuild }) =>
    REUSE.filter(([, flag]) => startBuild !== undefined && startBuild[flag] !== true).map(
      ([command]) =>
        `Start and build: ${functions} functions: relkit ${command} with nothing changed did not reuse the cache.`,
    ),
  );
  return [...missing, ...missed];
}
