/**
 * Stops `relkit dev` for a reason of its own: the application ended, or a part of the command
 * failed. The reason prints as an error before the shutdown line, and the command exits with a
 * failure status. A stop the user asked for goes to `requestStop` without a failure.
 */
import { Cause, MutableRef, Ref } from "effect";
import { createFailure, type Failure } from "relkit/diagnostics/failure";
import { recordOf } from "../cli-failure.js";
import { isLogLevelEnabled } from "relkit/runtime-effect";
import type { CliCommandContext } from "../main-support-types.js";
import { CLI_EXIT_CODES } from "../main-support.js";
import type { DevSession } from "./dev-session.js";
import { failedGeneration } from "./dev-generation-failed.js";

/**
 * Prints why the command cannot go on, then stops it.
 * @param session - The running session; one that already stops keeps its first reason, and logs
 *   this one for whoever reads the debug log.
 * @param failure - The reason.
 */
export function stopForFailure(session: DevSession, failure: Failure): void {
  if (session.isStopping || Ref.getUnsafe(session.state).stopFailure !== undefined) {
    session.log({ level: "debug", event: "dev.failed", fields: failedGeneration(failure) });

    return;
  }

  MutableRef.update(session.state.ref, (state) => ({ ...state, stopFailure: failure }));
  session.log({ level: "error", event: "dev.failed", fields: failedGeneration(failure) });
  session.nativeEngine.requestStop(new Error(failure.message));
}

/**
 * Stops the command after an error of its own reload work.
 * @param session - The running session.
 * @param cause - What the work failed with.
 */
export function stopForReloadFailure(session: DevSession, cause: Cause.Cause<unknown>): void {
  const reason = recordOf(Cause.squash(cause));

  stopForFailure(
    session,
    createFailure({
      code: "RELKIT_DEV_RELOAD_FAILED",
      message: "`relkit dev` can no longer reload the application.",
      causes: [reason],
    }),
  );
}

/**
 * Ends the command after its session closed.
 * @param session - The closed session.
 * @param context - Whether the command answers with a JSON document.
 * @returns The exit status. The reason prints here only when the log did not show it as an error:
 *   for a JSON answer, or below the level of `--log-level`.
 */
export function sessionExitCode(session: DevSession, context: CliCommandContext): number {
  const { stopFailure } = Ref.getUnsafe(session.state);

  if (stopFailure === undefined) {
    return CLI_EXIT_CODES.success;
  }

  const level = session.options.logger?.minimumLevel ?? "info";
  if (context.json || !isLogLevelEnabled("error", level)) {
    context.reporter.failure(stopFailure);
  }

  return CLI_EXIT_CODES.failure;
}
