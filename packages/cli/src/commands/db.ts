/** Runs finite database tooling inside the existing scoped filesystem/process capabilities. */
import { Cause, Effect } from "effect";
import { thrownOf } from "../cli-cause-evidence.js";
import { CliFailureError, cliValidation } from "../cli-errors.js";
import { fail, failWith, recordOf } from "../cli-failure.js";
import { migrateSummary } from "../database/migrate-summary.js";
import { MigrateResponse } from "../database/migrate.schemas.js";
import { workerFailure } from "../database/worker-failure.js";
import { runWorker } from "../database/worker-run.js";
import { CLI_EXIT_CODES, type CliCommandContext } from "../main-support.js";

const FAILED = "RELKIT_DB_MIGRATE_FAILED";

/** What to do when the worker did not say how far it came. */
const UNKNOWN_END = {
  text: "Some migrations may be applied. See which:",
  command: "relkit db migrate status",
};

/** Captures configuration/tool output and publishes only after worker and temporary cleanup settle. */
export const runDbEffect = Effect.fn("Cli.db.migrate")(
  function* (args: readonly string[], context: CliCommandContext) {
    yield* cliValidation(() => {
      if (args[0] !== "migrate" || !["create", "up", "down", "status"].includes(args[1] ?? ""))
        throw fail(
          "RELKIT_DB_CONFIG",
          "Expected relkit db migrate create | up | down | status.",
          2,
        );
    });
    const result = yield* runWorker(
      {
        module: "database/migrate-worker",
        cwd: context.cwd ?? process.cwd(),
        args: args.slice(1),
        unfinished: { code: FAILED, fix: UNKNOWN_END },
      },
      MigrateResponse,
    );
    if (!result.ok) {
      return yield* Effect.fail(workerFailure(result));
    }

    context.reporter.output(result, migrateSummary(result));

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
                  code: FAILED,
                  message: "The result of the migration could not be read.",
                  fix: UNKNOWN_END,
                  causes: [recordOf(error, FAILED)],
                });
          context.reporter.failure(recordOf(failure));

          return failure.exitCode;
        });
      }),
    ),
);
