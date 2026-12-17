/**
 * `relkit remove service <name> [--drop-tables]` (design D23, Labs): removes an imported service's
 * folder, its variables' lines in `.env.example` and the mount files under `src/routes` in the exact
 * shape the import commands write for it, and names every other application file that still refers
 * to it. The folder goes last. Its tables stay unless `--drop-tables` asks for the migration that
 * drops them, which is created, never applied. A folder whose `service.ts` is not an import changes nothing. The scaffold transaction
 * has no delete, so the files are removed directly, after every read and check has passed.
 */
import { join, resolve } from "node:path";
import { Effect, Option } from "effect";
import { CLI_EXIT_CODES, type CliCommandContext } from "../main-support.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { IMPORT_COMMAND_CODES, importFailure } from "./import-codes.js";
import { dbStepEffect, type DbStepResult } from "./import-db-step.js";
import { serviceReferencesEffect } from "./import-project.js";
import { readImportSource } from "./import-source.js";
import { installedContractsEffect } from "./installed-contract.js";

/**
 * Removes one import.
 * @param args - The remove arguments: `service`, the folder, `--drop-tables`, `--project-root`.
 * @param context - The invocation's presentation and cancellation.
 * @returns Success, or the status of a failed drop migration. Fails with
 *   `RELKIT_SERVICE_REMOVE_NOT_IMPORT` before any change for a folder that is not an import.
 * @experimental
 */
export const removeServiceEffect = Effect.fn("Imports.removeService")(function* (
  args: readonly string[],
  context: CliCommandContext,
) {
  const files = yield* CliFileSystem;
  const folder = args[1] ?? "";
  const flag = args.indexOf("--project-root");
  const root = resolve(context.cwd ?? process.cwd(), flag < 0 ? "." : (args[flag + 1] ?? "."));
  const path = `src/services/${folder}/service.ts`;
  const exists = /^[a-z][a-z0-9-]*$/u.test(folder) && (yield* files.exists(join(root, path)));
  const facts = exists ? readImportSource(yield* files.readText(join(root, path))) : undefined;
  if (facts === undefined)
    return yield* Effect.fail(
      importFailure(
        IMPORT_COMMAND_CODES.notImport,
        `relkit remove service removes imported services only. ${exists ? `${path} does not call importService` : `${path} does not exist`}, so nothing was changed. To remove your own service, delete its folder and the references to it.`,
      ),
    );
  const installed = yield* installedContractsEffect(root, facts.packageName).pipe(
    Effect.orElseSucceed(() => Option.none()),
  );
  const contract = Option.isSome(installed)
    ? installed.value.contracts[facts.exportName]
    : undefined;
  const variables = (contract?.env ?? []).map(
    (variable) => facts.env[variable.name] ?? variable.name,
  );
  const references = yield* serviceReferencesEffect(root, folder);
  const lines = [
    `Removed the import ${folder} (${facts.packageName}).`,
    `  Removed src/services/${folder}`,
  ];
  for (const file of references.mountsOnly) {
    yield* files.remove(join(root, file));
    lines.push(`  Removed ${file}`);
  }
  const example = join(root, ".env.example");
  if (variables.length > 0 && (yield* files.exists(example))) {
    const text = yield* files.readText(example);
    const kept = text.split("\n").filter((line) => !variables.includes(line.split("=")[0]!.trim()));
    if (kept.join("\n") !== text) {
      yield* files.writeText(example, kept.join("\n"));
      lines.push(`  Updated .env.example: removed ${variables.join(", ")}`);
    }
  }
  // Last, so a failed delete above leaves the import in place to run the command again.
  yield* files.remove(join(root, "src/services", folder));
  if (contract === undefined)
    lines.push(`${facts.packageName} is not installed, so its variables stay in .env.example.`);
  let status: number = CLI_EXIT_CODES.success;
  let step: DbStepResult["json"] = {};
  const tables = (contract?.entities.length ?? 0) > 0;
  if (args.includes("--drop-tables") && tables) {
    ({ status, json: step } = yield* dbStepEffect(
      ["migrate", "create", "--name", `remove-${folder}`],
      context,
      root,
    ));
    lines.push(
      status === CLI_EXIT_CODES.success
        ? "Next: Apply the migration that drops its tables with relkit db migrate up."
        : "The drop migration was not created. Fix the error above, then run relkit db migrate create.",
    );
  } else if (tables)
    lines.push(
      "Its tables stay in the database. The next relkit db migrate create writes a migration that drops them.",
    );
  if (references.referring.length > 0)
    lines.push(`Still refers to ${folder}:`, ...references.referring.map((file) => `  ${file}`));
  context.reporter.output(
    {
      ok: status === CLI_EXIT_CODES.success,
      removed: folder,
      mounts: references.mountsOnly,
      referring: references.referring,
      ...step,
    },
    lines.join("\n"),
  );

  return status;
});
