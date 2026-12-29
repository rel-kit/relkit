/**
 * Reads the contracts an installed package carries (design D23, D28 and D29, Labs): the library build
 * writes them to `dist/contract.json`, keyed by service name. The package is found as Node resolves a
 * bare import, in `node_modules` of the project or of any folder above it, without loading its code.
 */
import { dirname, join } from "node:path";
import { Effect, Option } from "effect";
import type { ExportContract } from "relkit/services";
import { cliAdapterError, type CliAdapterError } from "../cli-errors.js";
import { errorMessage, fail } from "../cli-failure.js";
import { CliFileSystem } from "../services/filesystem.service.js";

const INVALID = "RELKIT_SERVICE_CONTRACT_INVALID";

/**
 * An installed package with the contracts of its exported services.
 * @experimental
 */
export interface InstalledContracts {
  /** The package's name, from its `package.json`. */
  readonly name: string;
  /** The installed version, from its `package.json`. */
  readonly version: string;
  /** The folder the package is installed in. */
  readonly root: string;
  /** Each exported service's contract, keyed by service name. */
  readonly contracts: Readonly<Record<string, ExportContract>>;
}

/**
 * Finds the folder a package is installed in, from the project's `node_modules` upwards.
 * @param projectRoot - The application or package root.
 * @param packageName - The package's name, such as `@acme/moyasar`.
 * @returns The package's folder, or none when it is not installed.
 * @experimental
 */
export const installedPackageRootEffect = Effect.fn("Imports.installedPackageRoot")(function* (
  projectRoot: string,
  packageName: string,
) {
  const files = yield* CliFileSystem;
  let folder = projectRoot;
  for (;;) {
    const candidate = join(folder, "node_modules", packageName);
    if (yield* files.exists(join(candidate, "package.json"))) return Option.some(candidate);
    const parent = dirname(folder);
    if (parent === folder) return Option.none<string>();
    folder = parent;
  }
});

/**
 * Reads an installed package's name, version and contracts.
 * @param projectRoot - The application or package root.
 * @param packageName - The package's name.
 * @returns The package and its contracts; none when it is not installed. A package without
 * `dist/contract.json` is not a RelKit library and fails with `RELKIT_SERVICE_CONTRACT_INVALID`.
 * @experimental
 */
export const installedContractsEffect = Effect.fn("Imports.installedContracts")(function* (
  projectRoot: string,
  packageName: string,
) {
  const files = yield* CliFileSystem;
  const maybeRoot = yield* installedPackageRootEffect(projectRoot, packageName);
  if (Option.isNone(maybeRoot)) return Option.none<InstalledContracts>();
  const root = maybeRoot.value;
  const manifest = yield* parsedEffect<{ readonly name?: string; readonly version?: string }>(
    join(root, "package.json"),
    yield* files.readText(join(root, "package.json")),
  );
  const contractFile = join(root, "dist", "contract.json");
  if (!(yield* files.exists(contractFile)))
    return yield* Effect.fail(
      contractFailure(`${packageName} has no dist/contract.json, so it exports no RelKit service.`),
    );
  const contracts = yield* parsedEffect<Record<string, ExportContract>>(
    contractFile,
    yield* files.readText(contractFile),
  );

  return Option.some<InstalledContracts>(
    Object.freeze({
      name: manifest.name ?? packageName,
      version: manifest.version ?? "0.0.0",
      root,
      contracts: Object.freeze(contracts),
    }),
  );
});

/** Parses a JSON file's text, failing with an error that names the file. */
function parsedEffect<Value>(file: string, text: string) {
  return Effect.try({
    try: () => JSON.parse(text) as Value,
    catch: (error) => contractFailure(`${file} is not valid JSON: ${errorMessage(error)}.`),
  });
}

function contractFailure(message: string): CliAdapterError {
  return cliAdapterError("imports.contract", fail(INVALID, message));
}
