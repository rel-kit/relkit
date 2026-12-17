/**
 * `relkit add service <name> --from <package>` and `--all` (design D23, Labs): reads the installed
 * package, picks the exports and their folders, decides each import's entries, props, hook stubs
 * and mounts (asking or failing before anything is written), writes it all in one scaffold
 * transaction with the variables in `.env.example`, then creates the first migration when an
 * import has entities. No migration is applied. The result names what to fill in next.
 */
import { join } from "node:path";
import { Effect } from "effect";
import type { ExportContract } from "relkit/services";
import { cliPromise } from "../cli-errors.js";
import type { CliCommandContext } from "../main-support.js";
import { discoverProject } from "../scaffolding/project-discovery.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { applyImportWritesEffect, missingEnvLines } from "./import-apply.js";
import { chooseEntriesEffect } from "./import-bindings.js";
import { IMPORT_COMMAND_CODES, importFailure } from "./import-codes.js";
import type { MountFile } from "./import-mount-files.js";
import { chooseMountsEffect } from "./import-mounts.js";
import { mountedNamesEffect, projectImportsEffect, servedRoutesEffect } from "./import-project.js";
import type { ImportAsker } from "./import-prompts.js";
import { choosePropsEffect } from "./import-props.js";
import type { ImportRequest } from "./import-request.js";
import { finishImportEffect, type ImportSummary } from "./import-result.js";
import { importSource } from "./import-source.js";
import { importTargetsEffect, installedPackageEffect } from "./import-targets.js";

/**
 * Runs a new import, or every import with `--all`.
 * @param request - The parsed command.
 * @param context - The invocation's presentation and cancellation.
 * @param asker - The terminal's questions; undefined headless.
 * @returns The exit status: success, or the migration step's status when it fails after the
 *   files were written. Every other failure happens before a write, with its code.
 * @experimental
 */
export const importAddEffect = Effect.fn("Imports.add")(function* (
  request: ImportRequest,
  context: CliCommandContext,
  asker: ImportAsker | undefined,
) {
  const files = yield* CliFileSystem;
  const root = request.projectRoot;
  const installed = yield* installedPackageEffect(root, request.from);
  const discovery = yield* cliPromise("import.discover", () => discoverProject(root));
  if (discovery.layout?.kind === "flat")
    return yield* Effect.fail(
      importFailure(
        IMPORT_COMMAND_CODES.usage,
        "An import needs the grouped layout, with services under src/services. Run relkit migrate layout first.",
      ),
    );
  const targets = yield* importTargetsEffect(
    request,
    installed,
    yield* projectImportsEffect(root),
    asker,
  );
  const mounted = yield* mountedNamesEffect(root);
  const served = new Set(yield* servedRoutesEffect(root));
  const planned = new Set<string>();
  const exists = (path: string) =>
    planned.has(path) ? Effect.succeed(true) : files.exists(join(root, path));
  const envFile = join(root, ".env.example");
  let example = (yield* files.exists(envFile)) ? yield* files.readText(envFile) : "";
  const creates: MountFile[] = [];
  const env: { readonly name: string; readonly value: string }[] = [];
  const summary: ImportSummary = { lines: [], next: [], skipped: [] };
  for (const target of targets) {
    if (yield* files.exists(join(root, "src/services", target.folder)))
      return yield* Effect.fail(
        importFailure(
          IMPORT_COMMAND_CODES.collision,
          `src/services/${target.folder} already exists, so nothing was written. To bring an import up to date, add --update.`,
        ),
      );
    const contract = installed.contracts[target.exportName]!;
    const props = request.all ? ownProps(contract, request.props) : request.props;
    const hooks = Object.entries(contract.hooks)
      .filter(([, hook]) => hook.required)
      .map(([word, hook]) => ({ word, description: hook.description }));
    const service: MountFile = {
      path: `src/services/${target.folder}/service.ts`,
      content: importSource({
        folder: target.folder,
        packageName: installed.name,
        exportName: target.exportName,
        entries: yield* chooseEntriesEffect(
          target.folder,
          contract,
          discovery.profiles,
          request.entries,
          new Set(),
          asker,
        ),
        props: yield* choosePropsEffect(target.folder, contract, props, new Set(), asker),
        hooks,
        services: target.services,
      }),
    };
    const mounts = yield* chooseMountsEffect(
      target.folder,
      contract,
      request,
      mounted,
      served,
      exists,
      asker,
    );
    for (const file of [service, ...mounts.files]) planned.add(file.path);
    for (const file of mounts.files) for (const route of file.serves ?? []) served.add(route.key);
    creates.push(service, ...mounts.files);
    const lines = missingEnvLines(example, contract.env);
    env.push(...lines);
    example += lines.map((line) => `\n${line.name}=`).join("");
    summary.lines.push(
      `Imported ${target.exportName} from ${installed.name} ${installed.version} as ${target.folder}.`,
    );
    summary.skipped.push(...mounts.skipped);
    summary.next.push(...(target.next ?? []));
    for (const hook of hooks) summary.next.push(`Write the ${hook.word} hook in ${service.path}.`);
    for (const variable of contract.env.filter((item) => item.required))
      summary.next.push(`Set ${variable.name} in .env.`);
  }
  const result = yield* applyImportWritesEffect(
    discovery,
    { creates, updates: [], env },
    context.signal,
  );
  const migrate = targets.some(
    (target) => installed.contracts[target.exportName]!.entities.length > 0,
  );
  return yield* finishImportEffect(context, root, installed, {
    ...summary,
    created: result.createdFiles,
    updated: result.updatedFiles,
    ...(migrate
      ? { migrate: { name: targets.at(-1)!.folder, adoptTables: request.adoptTables } }
      : {}),
  });
});

/**
 * The `--prop` values an export takes, for `--all`, where each prop goes to the exports that have it.
 * @param contract - One export's contract.
 * @param props - Every `--prop`.
 * @returns The props whose key the export's schema lists.
 */
function ownProps(
  contract: ExportContract,
  props: Readonly<Record<string, string>>,
): Readonly<Record<string, string>> {
  const properties = (contract.props as { readonly properties?: object } | null)?.properties ?? {};
  return Object.fromEntries(Object.entries(props).filter(([key]) => key in properties));
}
