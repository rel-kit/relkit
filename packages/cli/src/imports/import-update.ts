/**
 * `relkit add service <name> --from <package> --update` (design D23, Labs): brings an existing
 * import up to date with the installed version. It adds a stub for each new required hook, the
 * props the contract now requires, an entry for a requirement that now needs a choice, the
 * variables `.env.example` lacks, and offers the suggested mounts no application file names yet.
 * It only inserts, so every line the developer wrote stays. An entry that no longer fits is
 * reported, not changed. With nothing to add, no file is written and the result says so.
 */
import { join } from "node:path";
import { Effect } from "effect";
import type { Failure } from "relkit/diagnostics/failure";
import { cliPromise } from "../cli-errors.js";
import type { CliCommandContext } from "../main-support.js";
import { discoverProject } from "../scaffolding/project-discovery.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { applyImportWritesEffect, missingEnvLines } from "./import-apply.js";
import { chooseEntriesEffect, requirementFits } from "./import-bindings.js";
import { IMPORT_COMMAND_CODES, importFailure, publicFailure } from "./import-codes.js";
import { chooseMountsEffect } from "./import-mounts.js";
import { mountedNamesEffect, servedRoutesEffect } from "./import-project.js";
import type { ImportAsker } from "./import-prompts.js";
import { choosePropsEffect } from "./import-props.js";
import type { ImportRequest } from "./import-request.js";
import { finishImportEffect } from "./import-result.js";
import { importWarning } from "./import-warnings.js";
import { addToImport, noAdditions } from "./import-source-edit.js";
import { readImportSource } from "./import-source.js";
import { installedPackageEffect } from "./import-targets.js";

/**
 * Brings one import up to date.
 * @param request - The parsed command, with its folder.
 * @param context - The invocation's presentation and cancellation.
 * @param asker - The terminal's questions; undefined headless.
 * @returns The exit status. Fails before any write with `RELKIT_ADD_USAGE` when the folder does
 *   not import the package, and with the codes of the entry, prop and mount choices.
 * @experimental
 */
export const importUpdateEffect = Effect.fn("Imports.update")(function* (
  request: ImportRequest,
  context: CliCommandContext,
  asker: ImportAsker | undefined,
) {
  const files = yield* CliFileSystem;
  const root = request.projectRoot;
  const folder = request.folder!;
  const path = `src/services/${folder}/service.ts`;
  const installed = yield* installedPackageEffect(root, request.from);
  const text = (yield* files.exists(join(root, path)))
    ? yield* files.readText(join(root, path))
    : "";
  const facts = readImportSource(text);
  if (facts === undefined || facts.packageName !== installed.name)
    return yield* Effect.fail(
      importFailure(
        IMPORT_COMMAND_CODES.usage,
        `${path} does not import from ${installed.name}, so there is nothing to update. Import it with relkit add service ${folder} --from ${installed.name}.`,
      ),
    );
  const contract = installed.contracts[facts.exportName];
  if (contract === undefined)
    return yield* Effect.fail(
      importFailure(
        IMPORT_COMMAND_CODES.usage,
        `${installed.name} ${installed.version} no longer exports ${facts.exportName}. It exports: ${Object.keys(installed.contracts).join(", ")}.`,
      ),
    );
  const discovery = yield* cliPromise("import.discover", () => discoverProject(root));
  // A flag for a key already written is dropped when it names the same entry; another entry would
  // add a second key, so it fails.
  const given: Record<string, string> = {};
  for (const fit of requirementFits(contract, discovery.profiles)) {
    const named = request.entries[fit.kind];
    if (named === undefined || facts.values[fit.key] === named) continue;
    if (facts.keys.has(fit.key))
      return yield* Effect.fail(
        importFailure(
          IMPORT_COMMAND_CODES.usage,
          `${path} already sets ${fit.key}. To use ${named}, edit the value in ${path}.`,
        ),
      );
    given[fit.kind] = named;
  }
  const additions = {
    entries: yield* chooseEntriesEffect(
      folder,
      contract,
      discovery.profiles,
      given,
      facts.keys,
      asker,
    ),
    props: yield* choosePropsEffect(
      folder,
      contract,
      Object.fromEntries(Object.entries(request.props).filter(([key]) => !facts.props.has(key))),
      facts.props,
      asker,
    ),
    hooks: Object.entries(contract.hooks)
      .filter(([word, hook]) => hook.required && !facts.hooks.has(word))
      .map(([word, hook]) => ({ word, description: hook.description })),
  };
  const warnings: Failure[] = [];
  for (const fit of requirementFits(contract, discovery.profiles)) {
    const written = facts.values[fit.key];
    if (written !== undefined && !fit.entries.includes(written))
      warnings.push(
        importWarning(
          IMPORT_COMMAND_CODES.requirement,
          `${folder} uses the ${fit.kind} entry ${written}, which no longer fits. Entries that fit: ${fit.entries.join(", ") || "none"}.`,
        ),
      );
  }
  const envFile = join(root, ".env.example");
  const example = (yield* files.exists(envFile)) ? yield* files.readText(envFile) : "";
  const renamed = contract.env.map((variable) => ({
    ...variable,
    name: facts.env[variable.name] ?? variable.name,
  }));
  const env = missingEnvLines(example, renamed);
  const mounts = yield* chooseMountsEffect(
    folder,
    contract,
    request,
    yield* mountedNamesEffect(root),
    yield* servedRoutesEffect(root),
    (file) => files.exists(join(root, file)),
    asker,
  );
  if (noAdditions(additions) && env.length === 0 && mounts.files.length === 0) {
    const current = `${folder} is up to date with ${installed.name} ${installed.version}.`;
    return yield* finishImportEffect(context, root, installed, {
      lines: [current],
      warnings,
      next: [],
      skipped: mounts.skipped,
      created: [],
      updated: [],
    });
  }
  // A call or options the edit cannot follow is a typed failure with the scaffold layer's code.
  const updates = noAdditions(additions)
    ? []
    : [
        {
          path,
          content: yield* Effect.try({
            try: () => addToImport(text, folder, additions),
            catch: publicFailure,
          }),
        },
      ];
  const result = yield* applyImportWritesEffect(
    discovery,
    { creates: mounts.files, updates, env },
    context.signal,
  );
  return yield* finishImportEffect(context, root, installed, {
    lines: [`Updated ${folder} to ${installed.name} ${installed.version}.`],
    warnings,
    next: [
      ...additions.hooks.map((hook) => `Write the ${hook.word} hook in ${path}.`),
      ...env.map((line) => `Set ${line.name} in .env.`),
      ...(contract.entities.length > 0
        ? ["If the package's tables changed, run relkit db migrate create."]
        : []),
    ],
    skipped: mounts.skipped,
    created: result.createdFiles,
    updated: result.updatedFiles,
  });
});
