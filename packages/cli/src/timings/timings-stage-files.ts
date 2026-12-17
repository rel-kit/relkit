/**
 * The files through which the processes of a staged `relkit check` share their timings: the
 * starter records when the preparing stage and the compiler ran, the preparing stage leaves its
 * spans, and the last stage adds both to its own recorder. Only `node:` modules are imported, so
 * the starter, which loads none of the CLI, stays small. These run after the command's Effect
 * has ended, so they read the process clock directly.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CHECK_STAGE_FILES } from "../check-stages.types.js";
import type { ReportedSpan, TimingSpan, TimingsRecorder } from "./timings.types.js";

/**
 * Tells whether the preparing stage handed work on to the compiler and the last stage. It does
 * not when the check ended in it, for example on an error before the type-check.
 * @param directory - Stage directory.
 * @returns True when a later stage will report the check.
 */
export function stageHandsOn(directory: string): boolean {
  return existsSync(join(directory, CHECK_STAGE_FILES.compiler));
}

/**
 * Tells whether a lookup in the starter handed the check back to the stages.
 * @param directory - Stage directory.
 * @returns True when the stages run and the last one reports the check.
 */
export function stageHandsBack(directory: string): boolean {
  return existsSync(join(directory, CHECK_STAGE_FILES.handback));
}

/**
 * Leaves the preparing stage's spans for the last stage.
 * @param recorder - Recorder of the preparing stage.
 * @param directory - Stage directory.
 */
export function handOnStagedSpans(recorder: TimingsRecorder, directory: string): void {
  addProcessLoad(recorder);
  writeFileSync(join(directory, CHECK_STAGE_FILES.timings), JSON.stringify(recorder.spans()));
}

/**
 * Adds a "load the CLI" span from this process's start to its first recorded span, so a stage
 * process's own start-up is a line of its own instead of time outside stages.
 * @param recorder - Recorder of a stage process.
 * @param after - Milliseconds from the origin at which the earlier stages ended; a last stage
 *   that runs in the starter loads the CLI only after them.
 */
export function addProcessLoad(recorder: TimingsRecorder, after = 0): void {
  const first = recorder.spans()[0];
  if (first === undefined) return;

  const start = Math.max(performance.timeOrigin - recorder.origin, after);
  if (first.start > start)
    recorder.add([{ name: "cli.load", start, duration: first.start - start }], {
      parent: undefined,
      at: recorder.now(),
    });
}

/**
 * Records, in the starter of a staged check, when one of its processes ran.
 * @param directory - Stage directory.
 * @param span - Stage name, start and duration, measured from the invocation's origin.
 */
export function recordStageTime(directory: string, span: ReportedSpan): void {
  const file = join(directory, CHECK_STAGE_FILES.stageTimes);
  writeFileSync(file, JSON.stringify([...(readJson<ReportedSpan[]>(file) ?? []), span]));
}

/**
 * Adds the preparing stage's spans and the starter's stage times to the last stage's recorder.
 * @param recorder - Recorder of the last stage.
 * @param directory - Stage directory.
 */
export function addStagedSpans(recorder: TimingsRecorder, directory: string): void {
  const times = readJson<ReportedSpan[]>(join(directory, CHECK_STAGE_FILES.stageTimes)) ?? [];
  addProcessLoad(recorder, Math.max(0, ...times.map((time) => (time.start ?? 0) + time.duration)));
  const prepared = readJson<TimingSpan[]>(join(directory, CHECK_STAGE_FILES.timings)) ?? [];
  // Identity 0 is free: recorders number their spans from 1.
  const preparing = times.some((time) => time.name === "check.stage.prepare");
  const nested = times.map((time) =>
    time.name === "check.stage.prepare" ? { ...time, id: 0 } : time,
  );
  const adopted = prepared.map((span) =>
    span.parent === undefined && preparing ? { ...span, parent: 0 } : span,
  );
  recorder.add([...nested, ...adopted], { parent: undefined, at: recorder.now() });
}

/**
 * Reads a JSON file the stages wrote.
 * @typeParam T - Shape the writer used.
 * @param file - Absolute path.
 * @returns The parsed value, or undefined when the file is absent.
 */
function readJson<T>(file: string): T | undefined {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : undefined;
}
