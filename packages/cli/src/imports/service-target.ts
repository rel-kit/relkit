/**
 * What `relkit service diff` and `relkit service info` name (design D28 and D29, Labs): an import's
 * folder in an application, whose `service.ts` names the package it imports, or an exported service
 * of the package in the current folder, whose last build wrote `.relkit/generated/contract.json`.
 * The service file is read as text; no code of the application or the package runs.
 */
import { join } from "node:path";
import { Effect, Option } from "effect";
import { camelCaseSegment } from "relkit/contracts";
import type { ExportContract } from "relkit/services";
import { fail, failWith, recordOf } from "../cli-failure.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import type { FileSystemCapabilities } from "../services/filesystem.types.js";
import { installedContractsEffect } from "./installed-contract.js";

/**
 * The name is neither an import nor an exported service, or the package is not installed.
 * @experimental
 */
export const SERVICE_UNKNOWN = "RELKIT_SERVICE_UNKNOWN";

const CONTRACT_INVALID = "RELKIT_SERVICE_CONTRACT_INVALID";

/**
 * A named service with its local contract.
 * @experimental
 */
export interface ServiceTarget {
  /** `import` for an import's folder, `package` for an exported service of this package. */
  readonly mode: "import" | "package";
  /** The application's service name (the folder in camelCase), or the exported service's name. */
  readonly service: string;
  /** The package's npm name. */
  readonly packageName: string;
  /** The installed or built version. */
  readonly version: string;
  /** The export's name in the package's contracts. */
  readonly exportName: string;
  /** The installed or built contracts of every export of the package. */
  readonly contracts: Readonly<Record<string, ExportContract>>;
}

/**
 * Finds the import or exported service a name refers to.
 * @param projectRoot - The application or package root.
 * @param name - An import's folder, such as `payments`, or an exported service's name.
 * @returns The target with its local contract; fails with `RELKIT_SERVICE_UNKNOWN` otherwise.
 * @experimental
 */
export const serviceTargetEffect = Effect.fn("Imports.serviceTarget")(function* (
  projectRoot: string,
  name: string,
) {
  const maybeImport = yield* importTargetEffect(projectRoot, name);
  if (Option.isSome(maybeImport)) return maybeImport.value;
  const maybePackage = yield* packageTargetEffect(projectRoot, name);
  if (Option.isSome(maybePackage)) return maybePackage.value;
  return yield* Effect.fail(
    fail(
      SERVICE_UNKNOWN,
      `${name} is not an imported service of this application (src/services/${name}/service.ts with importService) or an exported service of this package.`,
    ),
  );
});

/**
 * Reads an import's folder: its package from the `service.ts` text and its installed contracts.
 * @param projectRoot - The application root.
 * @param folder - The import's folder.
 * @returns The target, or none when the folder holds no import. Fails with
 *   `RELKIT_SERVICE_UNKNOWN` when the package it imports is not installed.
 * @experimental
 */
export const importTargetEffect = Effect.fn("Imports.importTarget")(function* (
  projectRoot: string,
  folder: string,
) {
  const files = yield* CliFileSystem;
  const candidates = [`src/services/${folder}/service.ts`, `src/${folder}/service.ts`];
  for (const file of candidates) {
    const path = join(projectRoot, file);
    if (!(yield* files.exists(path))) continue;
    const text = yield* files.readText(path);
    if (!text.includes("importService")) continue;
    const maybeBinding = importedBinding(text);
    if (Option.isNone(maybeBinding)) continue;
    const imported = maybeBinding.value;
    const maybeInstalled = yield* installedContractsEffect(projectRoot, imported.packageName);
    if (Option.isNone(maybeInstalled))
      return yield* Effect.fail(
        fail(SERVICE_UNKNOWN, `${file} imports ${imported.packageName}, which is not installed.`),
      );
    const installed = maybeInstalled.value;
    const contracts = installed.contracts;
    const exportName = contracts[imported.exportName] ? imported.exportName : onlyKey(contracts);
    return Option.some<ServiceTarget>({
      mode: "import",
      service: camelCaseSegment(folder),
      packageName: installed.name,
      version: installed.version,
      exportName,
      contracts,
    });
  }
  return Option.none<ServiceTarget>();
});

/** Reads an exported service of the package in the project root from its last build. */
const packageTargetEffect = Effect.fn("Imports.packageTarget")(function* (
  projectRoot: string,
  name: string,
) {
  const files = yield* CliFileSystem;
  const contractFile = join(projectRoot, ".relkit", "generated", "contract.json");
  const exportFile = join(projectRoot, "src", "services", name, "export.ts");
  if (!(yield* files.exists(contractFile))) {
    if (!(yield* files.exists(exportFile))) return Option.none<ServiceTarget>();
    return yield* Effect.fail(
      fail(SERVICE_UNKNOWN, `${name} has no contract yet. Run relkit build, then try again.`),
    );
  }
  const contracts = yield* readJson<Record<string, ExportContract>>(files, contractFile);
  const exportName = [name, camelCaseSegment(name)].find((key) => contracts[key] !== undefined);
  if (exportName === undefined) return Option.none<ServiceTarget>();
  const manifest = yield* readJson<{ name?: string; version?: string }>(
    files,
    join(projectRoot, "package.json"),
  );
  const contract = contracts[exportName]!;
  return Option.some<ServiceTarget>({
    mode: "package",
    service: exportName,
    packageName: manifest.name ?? contract.package.name,
    version: manifest.version ?? contract.package.version,
    exportName,
    contracts,
  });
});

/**
 * The package and export a `service.ts` imports: the binding passed to `importService` and the
 * bare module it is imported from.
 * @param text - The `service.ts` text.
 * @returns The package and the export's name in it, or none when it names none.
 * @experimental
 */
export function importedBinding(
  text: string,
): Option.Option<{ readonly packageName: string; readonly exportName: string }> {
  const local = /importService\(\s*([A-Za-z_$][\w$]*)/u.exec(text)?.[1];
  if (local === undefined) return Option.none();
  for (const match of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']([^"'.][^"']*)["']/gu)) {
    const specifier = match[2] ?? "";
    if (
      specifier === "relkit" ||
      specifier.startsWith("relkit/") ||
      specifier.startsWith("@relkit/")
    )
      continue;
    for (const part of (match[1] ?? "").split(",")) {
      const [imported = "", alias = imported] = part.trim().split(/\s+as\s+/u);
      if (alias.trim() !== local) continue;
      const parts = specifier.split("/");
      const packageName = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]!;
      return Option.some({ packageName, exportName: imported.trim() });
    }
  }
  return Option.none();
}

/** The only key of a record, else the empty string. */
function onlyKey(record: Readonly<Record<string, unknown>>): string {
  const keys = Object.keys(record);
  return keys.length === 1 ? keys[0]! : "";
}

/** Reads a JSON file. One that is not JSON is named; a failed read keeps its own error. */
function readJson<Value>(files: FileSystemCapabilities, file: string) {
  return files.readText(file).pipe(
    Effect.flatMap((text) =>
      Effect.try({
        try: () => JSON.parse(text) as Value,
        catch: (error) =>
          failWith({
            code: CONTRACT_INVALID,
            message: `${file} is not valid JSON.`,
            causes: [recordOf(error, CONTRACT_INVALID)],
          }),
      }),
    ),
  );
}
