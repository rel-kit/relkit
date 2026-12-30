/**
 * Runs `relkit auth generate`, `relkit add auth <plugin>` and `relkit remove auth <plugin>` in the
 * auth worker, and the same worker's stale check for `relkit check` and `relkit dev`. The worker
 * loads the application's TypeScript, so it runs in a child process with the application's
 * environment; only its result file is read back.
 */
import { Cause, Effect } from "effect";
import { AuthResponse } from "../auth/auth.schemas.js";
import { authSummary } from "../auth/auth-summary.js";
import { thrownOf } from "../cli-cause-evidence.js";
import { CliFailureError } from "../cli-errors.js";
import { failWith, recordOf } from "../cli-failure.js";
import { workerFailure } from "../database/worker-failure.js";
import { runWorker } from "../database/worker-run.js";
import { CLI_EXIT_CODES, type CliCommandContext } from "../main-support.js";

const CONFIG = "RELKIT_AUTH_CONFIG";

/** What to do when the worker did not say how far it came. */
const UNKNOWN_END = {
  text: "Some files may be written. Look at the changes of your auth and database services, then run the command again.",
};

/**
 * Runs the auth worker once.
 * @param cwd - The application root.
 * @param args - `<action> [plugin] [--database <service>]`.
 * @returns The worker's decoded result.
 */
export const runAuthWorker = Effect.fn("Cli.auth.worker")((cwd: string, args: readonly string[]) =>
  runWorker(
    { module: "auth/auth-worker", cwd, args, unfinished: { code: CONFIG, fix: UNKNOWN_END } },
    AuthResponse,
  ),
);

/** Runs one auth command and reports its result. */
export const runAuthEffect = Effect.fn("Cli.auth")(
  function* (args: readonly string[], context: CliCommandContext) {
    const result = yield* runAuthWorker(context.cwd ?? process.cwd(), args);
    if (!result.ok) {
      return yield* Effect.fail(workerFailure(result));
    }

    context.reporter.output(result, authSummary(result));

    return CLI_EXIT_CODES.success;
  },
  (effect, _args, context) =>
    effect.pipe(
      Effect.catchCause((cause) => {
        if (Cause.hasInterruptsOnly(cause)) return Effect.failCause(cause);
        const error = thrownOf(cause);
        return Effect.sync(() => {
          const failure =
            error instanceof CliFailureError
              ? error
              : failWith({
                  code: CONFIG,
                  message: "The result of the auth command could not be read.",
                  fix: UNKNOWN_END,
                  causes: [recordOf(error, CONFIG)],
                });
          context.reporter.failure(recordOf(failure));

          return failure.exitCode;
        });
      }),
    ),
);
