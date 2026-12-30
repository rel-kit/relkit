/**
 * Creates the recorder of one invocation and prints its report once: `relkit dev` after
 * readiness, `relkit check` and `relkit build` at exit. It always writes to standard error, so
 * standard output is the same with or without the option. In a staged `relkit check` the
 * preparing stage hands its spans to the last stage through the stage directory, unless the check
 * ended there; the last stage prints the whole check, with the preparing process and the compiler
 * as stages of their own. A lookup in the starter that hands the check back prints nothing: the
 * starter records it as a stage for the last one.
 */
import { Effect } from "effect";
import { plainLines } from "relkit/diagnostics/failure-printer";
import { recordOf } from "../cli-failure.js";
import type { CheckStageVariable } from "../check-stage-variable.js";
import { makeTimingsRecorder } from "./timings-recorder.js";
import { formatTimingsJson, formatTimingsTable, timingsReport } from "./timings-report.js";
import {
  addStagedSpans,
  handOnStagedSpans,
  stageHandsBack,
  stageHandsOn,
} from "./timings-stage-files.js";
import { takeTimingsOrigin, timingsFormatOf, timingsOrigin } from "./timings-process.js";
import { CliTimings } from "./timings.service.js";
import type { TimingsRecorder } from "./timings.types.js";

/** What one report needs. */
export interface TimingsPresentation {
  readonly recorder: TimingsRecorder;
  /** Standard error sink, one line per call. */
  readonly write: (line: string) => void;
  /** This process's place in a staged check, read before the check consumed it. */
  readonly stage?: CheckStageVariable | undefined;
}

/**
 * Creates the recorder of one invocation when it is a timed `dev`, `check` or `build`.
 * @param argv - Literal CLI arguments.
 * @returns A recorder measuring from the shared origin, or undefined.
 */
export function invocationRecorder(argv: readonly string[]): TimingsRecorder | undefined {
  takeTimingsOrigin(argv);
  const format = timingsFormatOf(argv);
  return format === undefined
    ? undefined
    : makeTimingsRecorder({ format, origin: timingsOrigin() });
}

/**
 * Writes the report, or hands the spans on when a later stage of a staged check reports it.
 * @param presentation - Recorder, sink and stage.
 */
export function presentTimings({ recorder, write, stage }: TimingsPresentation): void {
  if (recorder.reported()) return;

  // Spans from the other stages join before the report is claimed: after that nothing is added.
  const handsOn = stage?.name === "prepare" && stageHandsOn(stage.directory);
  if (handsOn) handOnStagedSpans(recorder, stage.directory);
  if (stage?.name === "finish") addStagedSpans(recorder, stage.directory);
  // A lookup in the starter that handed the check back: the starter times it as a stage.
  const handsBack = stage?.name === "lookup" && stageHandsBack(stage.directory);
  recorder.claimReport();
  if (handsOn || handsBack) return;

  const report = timingsReport(recorder.spans(), recorder.now());
  // A line of its own even when other output left its last line open.
  if (recorder.format === "json") write(`\n${formatTimingsJson(report)}`);
  else for (const line of formatTimingsTable(report)) write(line);
}

/**
 * Prints the report at the end of an invocation without letting a failure to print it replace
 * the command's own result.
 * @param presentation - Recorder, sink and stage.
 */
export function presentTimingsAtExit(presentation: TimingsPresentation): void {
  try {
    presentTimings(presentation);
  } catch (error) {
    const code = "RELKIT_TIMINGS_FAILED";
    plainLines(
      {
        code,
        message: "The timings could not be printed.",
        severity: "warning",
        causes: [recordOf(error, code)],
      },
      { severity: true },
    ).forEach((line) => presentation.write(line));
  }
}

/**
 * Writes one line of the report to the process's standard error, for a command given no sink.
 * @param line - Report line.
 */
export function writeStandardError(line: string): void {
  process.stderr.write(`${line}\n`);
}

/**
 * Prints the report from inside an invocation, as `relkit dev` does at readiness.
 * @param write - Standard error sink.
 * @returns Nothing; without a recorder it does nothing.
 */
export function presentTimingsEffect(write: (line: string) => void): Effect.Effect<void> {
  return Effect.gen(function* () {
    const recorder = yield* CliTimings;
    if (recorder === undefined) return;

    yield* Effect.sync(() => presentTimings({ recorder, write }));
  });
}

/** How long after "Ready" a `relkit dev` session settled, in milliseconds. */
export interface SessionSettled {
  /** The later of the two below. */
  readonly afterReady: number;
  /** The check worker's start and first check. */
  readonly worker: number;
  /** The type-check's first pass. */
  readonly typecheck: number;
}

/**
 * Prints, after the start's report, when the session settled: one JSON document or one line.
 * @param write - Standard error sink.
 * @param settled - Milliseconds after "Ready".
 * @returns Nothing; without a recorder it does nothing.
 */
export function presentSettledEffect(
  write: (line: string) => void,
  settled: SessionSettled,
): Effect.Effect<void> {
  return Effect.gen(function* () {
    const recorder = yield* CliTimings;
    if (recorder === undefined) return;

    const { afterReady, worker, typecheck } = settled;
    yield* Effect.sync(() =>
      write(
        recorder.format === "json"
          ? `\n${JSON.stringify({ settled })}`
          : `settled  ${afterReady} ms after Ready (check worker ${worker} ms, type-check ${typecheck} ms)`,
      ),
    );
  });
}
