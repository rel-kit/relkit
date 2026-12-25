/**
 * The variables imports add to `relkit env` (design D12, Labs). The check and startup add each
 * import's variables to the application's environment contract; `relkit env` does the same, so it
 * lists, checks and writes them under the name the importer reads each one by. Only a `service.ts`
 * whose text names a mounting call is loaded, so a project without an import loads nothing more.
 * Like the environment module itself, it is loaded in this process, not in the check's evaluator.
 */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Effect } from "effect";
import type { EnvDefinition, EnvShape } from "relkit/config";
import { bindImportSiblings, importedMembersOf, withImportedEnv } from "relkit/services";
import { cliAdapterError, cliOriginalError } from "../cli-errors.js";
import { SERVICE_FILES, serviceImportsOf } from "../compiler/discovery/service-imports.js";
import { namesMountingCall } from "../compiler/mounting-calls.js";
import type { FileSystemCapabilities } from "../services/filesystem.types.js";
import type { ModuleCapabilities } from "../services/modules.types.js";
import { EnvCommandError } from "./env-format.js";

/**
 * Adds the variables of every import in a project to its environment contract.
 * @param definition - The application's own contract.
 * @param root - The project root.
 * @param files - The project's file system.
 * @param modules - Loads a project module.
 * @returns The contract with each import's variables, or the same contract without an import; an
 *   `EnvCommandError` naming the `service.ts` that could not be loaded or made, with the import's
 *   code when it has one, such as `RELKIT_SERVICE_IMPORT_CONFLICT`.
 */
export const withImportVariablesEffect = Effect.fn("EnvironmentProject.imports")(function* (
  definition: EnvDefinition<EnvShape>,
  root: string,
  files: FileSystemCapabilities,
  modules: ModuleCapabilities,
) {
  const imports: (readonly [object, string, string])[] = [];
  for (const file of yield* files.files(root, SERVICE_FILES)) {
    if (!namesMountingCall(yield* files.readText(join(root, file)))) continue;
    const loaded = yield* modules
      .load(pathToFileURL(join(root, file)).href)
      .pipe(Effect.mapError((error) => importFailure(file, cliOriginalError(error))));
    const found = yield* Effect.try({
      try: () => serviceImportsOf(loaded, file),
      catch: (cause) => importFailure(file, cause),
    });
    for (const container of found.containers)
      imports.push([loaded[container] as object, found.service, file]);
  }
  if (imports.length === 0) return definition;
  // Every import is loaded before any is made, so each finds the folder of a sibling it calls.
  yield* Effect.try({
    try: () =>
      bindImportSiblings({
        imports: imports.map(([descriptor, service]) => ({ descriptor, service })),
      }),
    catch: (cause) => importFailure("the imported services", cause),
  });
  const members: unknown[] = [];
  for (const [value, service, file] of imports)
    yield* Effect.try({
      try: () => {
        for (const member of importedMembersOf(value, service)) members.push(member.descriptor);
      },
      catch: (cause) => importFailure(file, cause),
    });
  return yield* Effect.try({
    try: () => withImportedEnv(definition, members),
    catch: (cause) => importFailure("the environment contract", cause),
  });
});

/** An import that could not be read, naming where, with its code when it has one. */
function importFailure(where: string, cause: unknown) {
  const own = (cause as { readonly code?: unknown } | null)?.code;
  const code = typeof own === "string" && own.startsWith("RELKIT_") ? own : "RELKIT_ENV_FAILED";
  // A coded import error's message already starts with its code, which the report prints too.
  const message = (cause instanceof Error ? cause.message : String(cause)).replace(`${code}: `, "");
  return cliAdapterError("env.imports", new EnvCommandError(code, `${where}: ${message}`));
}
