/**
 * The `relkit db migrate create` step of an import command (design D23, Labs): `add service --from`
 * creates the import's migration, and `remove service --drop-tables` the one that drops its tables.
 * Under `--json` the step reports to a quiet reporter, and its result goes into the command's own
 * JSON document, so the command prints one document. Otherwise the step prints as it always does.
 */
import { Effect, Layer } from "effect";
import { failureJson } from "relkit/diagnostics/failure-printer";
import { runDbEffect } from "../commands/db.js";
import type { CliCommandContext } from "../main-support.js";
import { fileSystemLayer } from "../services/filesystem.service.js";
import { processLayer } from "../services/process.service.js";

/**
 * What the migration step did.
 * @experimental
 */
export interface DbStepResult {
  /** The step's exit status. */
  readonly status: number;
  /** Under `--json`, the step's own result or failure; otherwise empty. */
  readonly json: { readonly migration?: unknown; readonly error?: unknown };
}

/**
 * Runs `relkit db migrate <args>` in the application.
 * @param args - The arguments after `db`, such as `["migrate", "create", "--name", "payments"]`.
 * @param context - The command's context.
 * @param root - The application root.
 * @returns The status, with the step's result to fold into the command's JSON document.
 * @experimental
 */
export const dbStepEffect = Effect.fn("Imports.dbStep")(function* (
  args: readonly string[],
  context: CliCommandContext,
  root: string,
) {
  const json: { migration?: unknown; error?: unknown } = {};
  const reporter: CliCommandContext["reporter"] = context.json
    ? {
        output: (value) => void (json.migration = value),
        failure: (failure) => {
          json.error = failureJson(failure, { command: "db" });
          // The document on stdout is for a program; whoever watches the command reads this one.
          context.reporter.failure(failure);
        },
      }
    : context.reporter;
  const status = yield* runDbEffect(args, { ...context, cwd: root, reporter }).pipe(
    Effect.provide(Layer.merge(processLayer, fileSystemLayer)),
  );
  return { status, json } satisfies DbStepResult;
});
