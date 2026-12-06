/** Runs finite database tooling inside the existing scoped filesystem/process capabilities. */
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Cause, Effect, Schema } from "effect";
import { cliValidation } from "../cli-errors.js";
import { CLI_EXIT_CODES, fail, type CliCommandContext } from "../main-support.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { CliProcess } from "../services/process.service.js";
import { migrationSummary } from "../database/migration-summary.js";
import { MigrationResponse } from "../database/migration.schemas.js";
import { migrateSummary } from "../database/migrate-summary.js";
import { MigrateResponse } from "../database/migrate.schemas.js";
import { nodeTypeScriptFlags, runtime } from "../runtime/index.js";
import { oneShotEnvironment } from "../runtime/one-shot-environment.js";

/** The result of either worker: drizzle-kit's or relkit/database's. */
const DbResponse = Schema.Union([MigrationResponse, MigrateResponse]);

/** Captures configuration/tool output and publishes only after worker and temporary cleanup settle. */
export const runDbEffect = Effect.fn("Cli.db.migrate")(
  function* (args: readonly string[], context: CliCommandContext) {
    // A subcommand runs the migrations of relkit/database; bare `migrate` runs drizzle-kit for an
    // application that still uses @relkit/drizzle, until that package is removed.
    const subcommand = ["create", "up", "down", "status"].includes(args[1] ?? "");
    const config = yield* cliValidation(() => {
      if (
        args[0] !== "migrate" ||
        (!subcommand &&
          args.length !== 1 &&
          (args.length !== 3 || args[1] !== "--config" || !args[2]))
      )
        throw fail(
          "RELKIT_DB_CONFIG",
          "Expected relkit db migrate create | up | down | status, or relkit db migrate [--config <path>] for @relkit/drizzle.",
          2,
        );
      return args[2] ?? "drizzle.config.ts";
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
          new URL(
            `../database/${subcommand ? "migrate-worker" : "migration-worker"}.${extension}`,
            import.meta.url,
          ),
        );
        const cwd = context.cwd ?? process.cwd();
        // Node loads no dotenv file; the configuration and drizzle-kit see the application's files
        // under the process environment. Under Bun this is the process environment unchanged.
        const environment = yield* oneShotEnvironment(cwd);
        // The worker loads `drizzle.config.ts`, so on Node it runs with the TypeScript hooks.
        const [command, ...flags] =
          runtime.name === "bun" ? [process.execPath] : nodeTypeScriptFlags();
        const child = yield* processes.run({
          command: command!,
          args: subcommand
            ? [...flags, worker, resultPath, ...args.slice(1)]
            : [...flags, worker, config, resultPath],
          cwd,
          environment,
          maximumOutputBytes: 64 * 1024,
        });
        const response = yield* files
          .readText(resultPath)
          .pipe(
            Effect.flatMap((text) => Schema.decodeUnknownEffect(DbResponse)(JSON.parse(text))),
          );
        if (child.exitCode !== (response.ok ? 0 : response.exitCode))
          return yield* Effect.fail(
            fail("RELKIT_DB_MIGRATE_FAILED", "Migration worker did not complete successfully."),
          );
        return response;
      }),
    );
    if (!result.ok) {
      context.reporter.error(result.code, result.message);
      return result.exitCode;
    }
    context.reporter.output(
      result,
      "history" in result
        ? migrationSummary(result.applied, result.history)
        : migrateSummary(result),
    );
    return CLI_EXIT_CODES.success;
  },
  (effect, _args, context) =>
    effect.pipe(
      Effect.catchCause((cause) => {
        if (Cause.hasInterruptsOnly(cause)) return Effect.failCause(cause);
        return Effect.sync(() => {
          context.reporter.error(
            "RELKIT_DB_MIGRATE_FAILED",
            "Migration worker failed. Check configuration, installed tooling and SQL; no automatic retry or rollback was performed.",
          );
          return CLI_EXIT_CODES.failure;
        });
      }),
    ),
);
