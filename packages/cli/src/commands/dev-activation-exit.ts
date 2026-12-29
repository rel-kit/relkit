/**
 * Watches an unpublished generation while it is verified. A process that exits before it is
 * verified (a module that does not parse or throws while loading, a configuration that fails at
 * startup) fails the attempt at once with the error of the application, instead of leaving
 * verification to poll until its health timeout.
 */
import { Data, Effect } from "effect";
import { createFailure, type Failure } from "relkit/diagnostics/failure";
import { cliAdapterError } from "../cli-errors.js";
import { APP_START_FAILED } from "../supervisor/application-failure-codes.js";
import { candidateFailure } from "../supervisor/candidate-failure.js";
import type { StartedCandidate } from "../supervisor/index.js";
import type { DevActivationAttempt } from "./dev-activation.types.js";

/** Milliseconds to wait for the exited process's output streams to close. */
const OUTPUT_GRACE_MS = 1_000;

/** A candidate process ended before its generation was verified. */
export class CandidateExitedError extends Data.TaggedError("CandidateExitedError")<{
  /** What stopped the application, in one sentence. */
  readonly message: string;
  /**
   * Native exit code of the candidate process. Not named `exitCode`: the command line reads that
   * field of a failure as its own exit status, and a candidate that exits with 0 would end
   * `relkit dev` as a success.
   */
  readonly candidateExitCode: number;
  /** The error of the application with its code, file and line. */
  readonly failure: Failure;
  /** The stack of that error. */
  readonly applicationStack?: string;
}> {}

/**
 * Waits until an exited process has said everything: its error arrives with the end of its output.
 * @param candidate - A process that exited.
 * @returns Completion, at the latest after a second.
 */
export const settledOutput = Effect.fn("Dev.activation.output")((candidate: StartedCandidate) =>
  Effect.promise(() => candidate.output.catch(() => undefined)).pipe(
    Effect.timeoutOption(OUTPUT_GRACE_MS),
    Effect.asVoid,
  ),
);

/**
 * Fails when the candidate exits before the surrounding verification completes; race it with
 * verification. An exit that follows supersession or shutdown is theirs to report.
 * @param attempt - Unpublished generation, its cancellation and its output hold.
 * @param candidate - Started process.
 * @returns An effect that never succeeds; it fails with what stopped the application.
 */
export const failOnCandidateExit = Effect.fn("Dev.activation.exit")(function* (
  attempt: DevActivationAttempt,
  candidate: StartedCandidate,
) {
  const exitCode = yield* Effect.promise(() => candidate.exited);
  if (attempt.signal.aborted) {
    return yield* Effect.never;
  }

  yield* settledOutput(candidate);
  const reported = candidateFailure(candidate.process);
  const failure =
    reported?.failure ??
    attempt.output.diagnostic ??
    createFailure({
      code: APP_START_FAILED,
      message: `The application exited with code ${exitCode} before it was ready.`,
      fix: { text: "Look for a call of `process.exit`, or for a system that ran out of memory." },
    });

  return yield* Effect.fail(
    cliAdapterError(
      "dev.candidate.exited",
      new CandidateExitedError({
        message: failure.message,
        candidateExitCode: exitCode,
        failure,
        ...(reported?.stack === undefined ? {} : { applicationStack: reported.stack }),
      }),
    ),
  );
});
