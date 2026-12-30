/** Turns whatever a command threw into the one failure the CLI prints, with its exit status. */
import type { Failure, FailureInput } from "relkit/diagnostics/failure";
import { causeOf, createFailure, failureOf, systemFailure } from "relkit/diagnostics/failure";
import { failuresBeside } from "./cli-cause-evidence.js";
import { CliFailureError, cliOriginalError } from "./cli-errors.js";
import { isUncaught, SIGNAL_EXIT_CODES } from "./invocation-signals.js";
import type { CliFailure } from "./main-support-types.js";

type StopSignal = keyof typeof SIGNAL_EXIT_CODES;

/**
 * Constructs the typed product failure while retaining public code/exit fields.
 * @param code - Existing product or usage code.
 * @param message - Existing public diagnostic.
 * @param exitCode - Existing exit status, defaulting to failure.
 * @param signal - Optional native signal.
 * @returns An Error-compatible tagged failure.
 */
export function fail(
  code: string,
  message: string,
  exitCode = 1,
  signal?: StopSignal,
): CliFailureError {
  return new CliFailureError({
    code,
    message,
    exitCode,
    ...(signal === undefined ? {} : { signal }),
  });
}

/**
 * Constructs a product failure that knows more than its code and message.
 * @param input - The parts of the failure.
 * @param exitCode - Exit status of the command.
 * @returns An Error-compatible tagged failure that carries the record.
 * @example throw failWith({ code: "RELKIT_ADD_USAGE", message, fix: { text, command } }, 2);
 */
export function failWith(input: FailureInput, exitCode = 1): CliFailureError {
  const failure = createFailure(input);

  return new CliFailureError({ code: failure.code, message: failure.message, exitCode, failure });
}

/**
 * Preserves signal-specific public cancellation codes.
 * @param signal - Received native signal.
 * @returns The established interruption failure.
 */
export function failSignal(signal: StopSignal): CliFailure {
  return fail("RELKIT_INTERRUPTED", `Received ${signal}.`, SIGNAL_EXIT_CODES[signal], signal);
}

/**
 * Applies the terminal invocation error policy after owned cleanup completes.
 * @param error - Original failure or cause restored at the compatibility edge.
 * @param signal - Invocation cancellation, which retains precedence.
 * @returns The failure to print; one with public code and exit status keeps its identity.
 */
export function toFailure(error: unknown, signal: AbortSignal): CliFailure {
  if (signal.aborted) {
    return isCliFailure(signal.reason)
      ? signal.reason
      : fail("RELKIT_INTERRUPTED", "Operation interrupted.", 130);
  }

  const original = cliOriginalError(error);

  return isCliFailure(original) ? original : failWith(recordOf(original));
}

/**
 * Reads the record of a failure, with every failure that ended the command beside it.
 * @param thrown - The failure of an invocation, or any caught value.
 * @param fallback - The code of an error that has neither a RelKit code nor a known system one.
 * @returns The record the printer lays out.
 */
export function recordOf(thrown: unknown, fallback = "RELKIT_INTERNAL_ERROR"): Failure {
  if (isUncaught(thrown)) {
    return recordOf(thrown.cause, fallback);
  }

  const [first, ...rest] = [thrown, ...failuresBeside(thrown)].map((error) =>
    singleRecord(error, fallback),
  );

  return rest.length === 0
    ? first!
    : createFailure({
        code: first!.code,
        message: `${rest.length + 1} failures ended the command.`,
        causes: [first!, ...rest],
      });
}

/**
 * Adds the stack of an unexpected error, which prints only with `--verbose`.
 * @param failure - The record of the error.
 * @param thrown - The error.
 * @returns The record, with the stack as output when RelKit did not expect the error.
 */
export function withStack(failure: Failure, thrown: unknown): Failure {
  const original = cliOriginalError(thrown);

  return failure.code === "RELKIT_INTERNAL_ERROR" &&
    failure.output === undefined &&
    original instanceof Error &&
    original.stack !== undefined
    ? createFailure({ ...failure, output: { source: "RelKit", text: original.stack } })
    : failure;
}

/**
 * Formats an existing terminal diagnostic without changing Error identity.
 * @param error - Error or other thrown value.
 * @returns Existing message or native string representation.
 */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Only RelKit codes are public; a native code such as ENOENT is what was found. */
function singleRecord(thrown: unknown, fallback: string): Failure {
  const original = cliOriginalError(thrown);

  return failureOf(original) ?? systemFailure(original) ?? causeOf(original, fallback);
}

/** Narrows public error fields without trusting a tagged string or casting authority. */
function isCliFailure(value: unknown): value is CliFailure {
  return (
    value instanceof Error &&
    "code" in value &&
    typeof value.code === "string" &&
    "exitCode" in value &&
    typeof value.exitCode === "number" &&
    (!("signal" in value) ||
      value.signal === undefined ||
      Object.hasOwn(SIGNAL_EXIT_CODES, String(value.signal)))
  );
}
