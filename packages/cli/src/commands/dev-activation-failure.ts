/** Names why a generation was not served, and keeps what the application printed with it. */
import type { Failure } from "relkit/diagnostics/failure";
import { causeOf, createFailure, systemFailure } from "relkit/diagnostics/failure";
import { cliOriginalError } from "../cli-errors.js";
import { recordOf } from "../cli-failure.js";
import { CandidateVerificationError } from "../supervisor/verification-error.js";
import { CandidateExitedError } from "./dev-activation-exit.js";
import type { DevActivationAttempt } from "./dev-activation.types.js";
import { takeOutputTail } from "./dev-held-output.js";

/** What the last line says when `relkit dev` could not start the application. */
const NOT_STARTED = "The application did not start.";

/**
 * Builds the record of a failed attempt and takes the output held for it.
 * @typeParam Thrown - The failure, narrowed here.
 * @param attempt - The unpublished generation.
 * @param thrown - Why it failed.
 * @returns The error first, then the end of the application's output, then the outcome.
 */
export function activationFailure<Thrown>(attempt: DevActivationAttempt, thrown: Thrown): Failure {
  const original = cliOriginalError(thrown);
  const record =
    original instanceof CandidateVerificationError
      ? verificationFailure(original, attempt.output.diagnostic)
      : recordOf(original);
  const verbose = attempt.session.options.terminal?.verbose === true;
  const stack =
    verbose && original instanceof CandidateExitedError ? original.applicationStack : undefined;
  const text = [takeOutputTail(attempt.output), stack].filter((part) => part !== undefined);

  return createFailure({
    ...record,
    ...(text.length === 0
      ? {}
      : { output: { source: "your application", text: text.join("\n\n") } }),
    ...(attempt.initial ? { outcome: NOT_STARTED } : {}),
  });
}

/**
 * Tells an application that did not start from work before it, such as a build that failed.
 * @typeParam Thrown - The failure, narrowed here.
 * @param thrown - Why the attempt failed.
 * @returns Whether the application's process ended or did not become ready.
 */
export function stoppedApplication<Thrown>(thrown: Thrown): boolean {
  const original = cliOriginalError(thrown);

  return original instanceof CandidateExitedError || original instanceof CandidateVerificationError;
}

/** What to look for when the application answered nothing. */
const SLOW_START =
  "Look for startup code that waits, such as a connection or an `await` outside of a function.";

/** Adds why an application did not answer: the failure it logged, or the last answer it gave. */
function verificationFailure(
  error: CandidateVerificationError,
  logged: Failure | undefined,
): Failure {
  const { code, message, cause } = error;
  const last = cause === undefined ? undefined : (systemFailure(cause) ?? causeOf(cause, code));
  const reason = logged ?? last;

  return createFailure({
    code,
    message,
    // The address in the last error is the application's own, so its advice would mislead.
    ...(logged === undefined && last !== undefined ? { fix: { text: SLOW_START } } : {}),
    ...(reason === undefined ? {} : { causes: [reason] }),
  });
}
