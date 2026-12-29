/**
 * Runs `relkit auth generate`, `relkit add auth <plugin>` and `relkit remove auth <plugin>` in the
 * auth worker, and the same worker's stale check for `relkit check` and `relkit dev`. The worker
 * loads the application's TypeScript, so it runs in a child process with the application's
 * environment; only its result file is read back.
 */
import { thrownOf } from "../cli-cause-evidence.js";
import { createFailure } from "relkit/diagnostics/failure";
import { recordOf } from "../cli-failure.js";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Cause, Effect, Schema } from "effect";
import { CLI_EXIT_CODES, type CliCommandContext } from "../main-support.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { CliProcess } from "../services/process.service.js";
import { AuthResponse } from "../auth/auth.schemas.js";
import { authSummary } from "../auth/auth-summary.js";
import { nodeTypeScriptFlags, runtime } from "../runtime/index.js";
import { oneShotEnvironment } from "../runtime/one-shot-environment.js";

/**
 * Runs the auth worker once.
 * @param cwd - The application root.
 * @param args - `<action> [plugin] [--database <service>]`.
 * @returns The worker's decoded result.
 */
export const runAuthWorker = Effect.fn("Cli.auth.worker")(function* (
  cwd: string,
  args: readonly string[],
) {
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const files = yield* CliFileSystem;
      const processes = yield* CliProcess;
      // The worker accepts only a result file in a directory of this prefix.
      const temporary = yield* Effect.acquireRelease(
        files.stage(join(tmpdir(), "relkit-db-migrate-")),
        (path) => files.remove(path).pipe(Effect.orDie),
      );
      const resultPath = join(temporary, "result.json");
      const extension = import.meta.url.endsWith(".ts") ? "ts" : "js";
      const worker = fileURLToPath(new URL(`../auth/auth-worker.${extension}`, import.meta.url));
      const environment = yield* oneShotEnvironment(cwd);
      const [command, ...flags] =
        runtime.name === "bun" ? [process.execPath] : nodeTypeScriptFlags();
      yield* processes.run({
        command: command!,
        args: [...flags, worker, resultPath, ...args],
        cwd,
        environment,
        maximumOutputBytes: 64 * 1024,
      });
      return yield* files
        .readText(resultPath)
        .pipe(Effect.flatMap((text) => Schema.decodeUnknownEffect(AuthResponse)(JSON.parse(text))));
    }),
  );
});

/** Runs one auth command and reports its result. */
export const runAuthEffect = Effect.fn("Cli.auth")(
  function* (args: readonly string[], context: CliCommandContext) {
    const result = yield* runAuthWorker(context.cwd ?? process.cwd(), args);
    if (!result.ok) {
      context.reporter.failure(createFailure(result));
      return result.exitCode;
    }
    context.reporter.output(result, authSummary(result));
    return CLI_EXIT_CODES.success;
  },
  (effect, _args, context) =>
    effect.pipe(
      Effect.catchCause((cause) => {
        if (Cause.hasInterruptsOnly(cause)) return Effect.failCause(cause);
        return Effect.sync(() => {
          context.reporter.failure(
            createFailure({
              code: "RELKIT_AUTH_CONFIG",
              message: "The auth command failed and applied nothing.",
              causes: [recordOf(thrownOf(cause), "RELKIT_AUTH_CONFIG")],
            }),
          );
          return CLI_EXIT_CODES.failure;
        });
      }),
    ),
);
