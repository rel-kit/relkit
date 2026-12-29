/** Prints a failed `migrate` or `rename` in the result object these commands have. */
import { Cause, Effect } from "effect";
import type { Failure } from "relkit/diagnostics/failure";
import { redactFailure } from "relkit/diagnostics/failure";
import { failureJson } from "relkit/diagnostics/failure-printer";
import { thrownOf } from "../cli-cause-evidence.js";
import { CliFailureError, cliOriginalError } from "../cli-errors.js";
import { recordOf } from "../cli-failure.js";
import { failureLines, PIPED } from "../cli-reporter.js";
import type { CliCommandContext } from "../main-support.js";

/**
 * Runs a command and prints its failure. The report also runs after Ctrl+C, when it may be the only
 * word on files that could not be put back.
 * @typeParam E - Failures of the command.
 * @typeParam R - Services of the command.
 * @param effect - The command; it stays interruptible.
 * @param context - Output form of the invocation.
 * @param fallback - The code of a failure that has none.
 * @returns The exit status.
 */
export function reportingMigrationFailure<E, R>(
  effect: Effect.Effect<number, E, R>,
  context: CliCommandContext,
  fallback: string,
): Effect.Effect<number, E, R> {
  return Effect.uninterruptibleMask((interruptible) =>
    interruptible(effect).pipe(
      Effect.catchCause((cause) => reportMigrationFailure(cause, context, fallback)),
    ),
  );
}

/**
 * Prints every failure of a cause as one result.
 * @typeParam E - Failures of the command.
 * @param cause - How the command failed. A defect or an interruption stays with the caller. One
 *   whose files could not be put back is printed first, and its signal still ends the command.
 * @param context - Output form of the invocation.
 * @param fallback - The code of a failure that has none.
 * @returns The exit status, or the unchanged cause.
 */
export function reportMigrationFailure<E>(
  cause: Cause.Cause<E>,
  context: CliCommandContext,
  fallback: string,
) {
  const interrupted = Cause.hasInterrupts(cause);
  if (Cause.hasDies(cause) || (interrupted && !isUnrestored(cause))) {
    return Effect.failCause(cause);
  }

  const thrown = thrownOf(cause);
  const original = cliOriginalError(thrown);
  const failure = redactFailure(recordOf(thrown, fallback));

  const print = Effect.sync(() => {
    context.reporter.output(
      {
        ok: false,
        status: "refused",
        layout: null,
        moves: [],
        edits: [],
        warnings: [],
        conflicts: [{ message: failure.message }],
        verification: "not-run",
        nextSteps: [],
        error: failureJson(failure, { command: context.command }),
      },
      failureText(failure, context),
    );

    return original instanceof CliFailureError ? original.exitCode : 1;
  });

  return interrupted ? Effect.andThen(print, Effect.failCause(cause)) : print;
}

/** Whether a cause holds the failure that names the record of files that were not put back. */
function isUnrestored<E>(cause: Cause.Cause<E>): boolean {
  return cause.reasons.some((reason) => {
    const error = Cause.isFailReason(reason) ? cliOriginalError(reason.error) : undefined;

    return error instanceof CliFailureError && /_RECOVERY_(?:FAILED|CONFLICT)$/u.test(error.code);
  });
}

/**
 * Lays a failure out for standard output, where these commands print theirs.
 * @param failure - The failure.
 * @param context - Output form of the invocation.
 * @returns The text.
 */
export function failureText(
  failure: Failure,
  { form = PIPED, command }: CliCommandContext,
): string {
  return failureLines(failure, form, command).join("\n");
}
