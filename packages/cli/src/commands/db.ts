/** Runs finite database tooling inside the existing scoped filesystem/process capabilities. */
import { thrownOf } from "../cli-cause-evidence.js";
import { createFailure } from "relkit/diagnostics/failure";
import { recordOf } from "../cli-failure.js";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Cause, Effect, Schema } from "effect";
import { CliFailureError, cliValidation } from "../cli-errors.js";
import { CLI_EXIT_CODES, fail, type CliCommandContext } from "../main-support.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { CliProcess } from "../services/process.service.js";
import { migrateSummary } from "../database/migrate-summary.js";
import { MigrateResponse } from "../database/migrate.schemas.js";
import { nodeTypeScriptFlags, runtime } from "../runtime/index.js";
import { oneShotEnvironment } from "../runtime/one-shot-environment.js";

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
    const result = yield* Effect.scoped(
      Effect.gen(function* () {
        const files = yield* CliFileSystem;
        const processes = yield* CliProcess;
        const temporary = yield* Effect.acquireRelease(
          files.stage(join(tmpdir(), "relkit-db-migrate-")),
          (path) => files.remove(path).pipe(Effect.orDie),
        );
        const resultPath = join(temporary, "result.json");
        const extension = import.meta.url.endsWith(".ts") ? "ts" : "js";
        const worker = fileURLToPath(
          new URL(`../database/migrate-worker.${extension}`, import.meta.url),
        );
        const cwd = context.cwd ?? process.cwd();
        // Node loads no dotenv file; the worker sees the application's files under the process
        // environment. Under Bun this is the process environment unchanged.
        const environment = yield* oneShotEnvironment(cwd);
        // The worker loads `relkit.config.ts`, so on Node it runs with the TypeScript hooks.
        const [command, ...flags] =
          runtime.name === "bun" ? [process.execPath] : nodeTypeScriptFlags();
        const child = yield* processes.run({
          command: command!,
          args: [...flags, worker, resultPath, ...args.slice(1)],
          cwd,
          environment,
          maximumOutputBytes: 64 * 1024,
        });
        const response = yield* files
          .readText(resultPath)
          .pipe(
            Effect.flatMap((text) => Schema.decodeUnknownEffect(MigrateResponse)(JSON.parse(text))),
          );
        if (child.exitCode !== (response.ok ? 0 : response.exitCode))
          return yield* Effect.fail(
            fail("RELKIT_DB_MIGRATE_FAILED", "Migration worker did not complete successfully."),
          );
        return response;
      }),
    );
    if (!result.ok) {
      context.reporter.failure(createFailure(result));
      return result.exitCode;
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
          // A usage or product failure keeps its own code, such as RELKIT_DB_CONFIG for a bare
          // `relkit db migrate`.
          if (error instanceof CliFailureError) {
            context.reporter.failure(recordOf(error));
            return error.exitCode;
          }
          context.reporter.failure(
            createFailure({
              code: "RELKIT_DB_MIGRATE_FAILED",
              message: "The migration command failed. Nothing was retried or rolled back.",
              causes: [recordOf(error, "RELKIT_DB_MIGRATE_FAILED")],
            }),
          );
          return CLI_EXIT_CODES.failure;
        });
      }),
    ),
);
