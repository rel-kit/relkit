/**
 * Which exports an import command writes, and into which folders (design D18 and D23, Labs). It
 * reads the installed package, or fails with the install command for the project's package
 * manager; picks the export (`--export`, else the only one, else a question, else a coded
 * failure); and, for an export that calls a sibling no folder imports, offers to import the
 * sibling first. `--all` takes every export into a folder named after it, each sibling bound to the
 * folder of the same name.
 */
import { Effect, Option } from "effect";
import { packageManagerCommands, projectPackageManager } from "create-relkit/package-manager";
import { failWith } from "../cli-failure.js";
import { normalizeArtifactName } from "../scaffolding/add-name.js";
import { IMPORT_COMMAND_CODES, importFailure } from "./import-codes.js";
import type { ImportAsker } from "./import-prompts.js";
import type { ProjectImport } from "./import-project.js";
import type { ImportRequest } from "./import-request.js";
import { installedContractsEffect, type InstalledContracts } from "./installed-contract.js";

/**
 * One export to import into one folder.
 * @experimental
 */
export interface ImportTarget {
  /** The service folder. */
  readonly folder: string;
  /** The export's name in the package. */
  readonly exportName: string;
  /** The folder serving each sibling, written as `services`; empty when the default fits. */
  readonly services: Readonly<Record<string, string>>;
  /** What to run next, such as the import of a sibling the developer declined. */
  readonly next?: readonly string[];
}

/**
 * The installed package, or a failure that gives its install command.
 * @param projectRoot - The application root.
 * @param packageName - The package to import from.
 * @returns The package's contracts. Fails with `RELKIT_SERVICE_IMPORT_NOT_INSTALLED`.
 * @experimental
 */
export const installedPackageEffect = Effect.fn("Imports.installedPackage")(function* (
  projectRoot: string,
  packageName: string,
) {
  const installed = yield* installedContractsEffect(projectRoot, packageName);
  if (Option.isSome(installed)) return installed.value;
  const { add } = packageManagerCommands(projectPackageManager(projectRoot));
  return yield* Effect.fail(
    failWith({
      code: IMPORT_COMMAND_CODES.notInstalled,
      message: `${packageName} is not installed, so nothing was written.`,
      fix: { text: "Install it, then run the import again:", command: `${add} ${packageName}` },
    }),
  );
});

/**
 * The exports to write and their folders.
 * @param request - The command's request.
 * @param installed - The package.
 * @param imports - The application's current imports.
 * @param asker - The terminal's questions; undefined headless.
 * @returns The targets, a sibling to import first before the export that calls it. Fails with
 *   `RELKIT_ADD_USAGE` for an unknown export, `RELKIT_SERVICE_IMPORT_CHOICE_REQUIRED` when the
 *   export or a sibling's folder must be chosen headless, and `RELKIT_SERVICE_IMPORT_SIBLING_MISSING`
 *   when a sibling is imported by no folder and cannot be offered.
 * @experimental
 */
export const importTargetsEffect = Effect.fn("Imports.targets")(function* (
  request: ImportRequest,
  installed: InstalledContracts,
  imports: readonly ProjectImport[],
  asker: ImportAsker | undefined,
) {
  const names = Object.keys(installed.contracts).sort();
  if (request.all)
    return names.map((exportName): ImportTarget => ({
      folder: folderOf(exportName),
      exportName,
      services: Object.fromEntries(
        installed.contracts[exportName]!.siblings.map((sibling) => [sibling, folderOf(sibling)]),
      ),
    }));
  const exportName = yield* exportNameEffect(request, installed, names, asker);
  const first: ImportTarget[] = [];
  const next: string[] = [];
  const services: Record<string, string> = {};
  for (const sibling of installed.contracts[exportName]!.siblings) {
    const folders = imports
      .filter(({ facts }) => facts.packageName === installed.name && facts.exportName === sibling)
      .map(({ folder }) => folder);
    if (folders.length > 1) {
      if (asker === undefined)
        return yield* Effect.fail(
          importFailure(
            IMPORT_COMMAND_CODES.choiceRequired,
            `${request.folder} calls ${sibling}, which several folders import: ${folders.join(", ")}. Run it in a terminal to choose, or add services: { ${sibling}: "<folder>" } to the import by hand.`,
          ),
        );
      services[sibling] = yield* asker.choose(
        `Which folder serves ${sibling} for ${request.folder}?`,
        folders,
      );
      continue;
    }
    if (folders.length === 1) continue;
    const folder = folderOf(sibling);
    const command = `relkit add service ${folder} --from ${installed.name} --export ${sibling}`;
    const offer = `${request.folder} calls ${sibling} of ${installed.name}, which no folder imports. Import it first into src/services/${folder}?`;
    if (asker !== undefined && (yield* asker.confirm(offer, true)) && folder !== request.folder) {
      first.push({ folder, exportName: sibling, services: {} });
      continue;
    }
    if (asker === undefined)
      return yield* Effect.fail(
        importFailure(
          IMPORT_COMMAND_CODES.siblingMissing,
          `${request.folder} calls ${sibling} of ${installed.name}, which no folder imports, so nothing was written. Import it first with ${command}, or import every export with --all.`,
        ),
      );
    next.push(`Import ${sibling} with ${command}.`);
  }

  return [...first, { folder: request.folder!, exportName, services, next }];
});

/**
 * The export to import: `--export`, the package's only one, or the developer's choice.
 * @param request - The command's request.
 * @param installed - The package.
 * @param names - The package's exports, sorted.
 * @param asker - The terminal's questions; undefined headless.
 * @returns The export's name.
 */
const exportNameEffect = Effect.fn("Imports.exportName")(function* (
  request: ImportRequest,
  installed: InstalledContracts,
  names: readonly string[],
  asker: ImportAsker | undefined,
) {
  if (request.exportName !== undefined) {
    if (names.includes(request.exportName)) return request.exportName;
    return yield* Effect.fail(
      importFailure(
        IMPORT_COMMAND_CODES.usage,
        `${installed.name} exports no service ${request.exportName}. It exports: ${names.join(", ")}.`,
      ),
    );
  }
  if (names.length === 1) return names[0]!;
  if (names.length === 0)
    return yield* Effect.fail(
      importFailure(IMPORT_COMMAND_CODES.usage, `${installed.name} exports no service.`),
    );
  if (asker === undefined)
    return yield* Effect.fail(
      importFailure(
        IMPORT_COMMAND_CODES.choiceRequired,
        `${installed.name} exports several services: ${names.join(", ")}. Pass --export <service>, or --all to import every one.`,
      ),
    );
  return yield* asker.choose(
    `Which export of ${installed.name} should ${request.folder} import?`,
    names,
  );
});

/**
 * The folder an export is imported into by default: its name in kebab-case.
 * @param exportName - The export's name, such as `paymentPlans`.
 * @returns The folder, such as `payment-plans`.
 * @experimental
 */
export function folderOf(exportName: string): string {
  return normalizeArtifactName(exportName).fileStem;
}
