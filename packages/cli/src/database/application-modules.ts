/**
 * Loads modules of the application's own dependencies inside a worker, so its files and RelKit's
 * tooling share one copy of each package, and names a package that is not there.
 */
import { join, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { Schema } from "effect";
import { packageManagerCommands, projectPackageManager } from "create-relkit/package-manager";
import type { CliFailureError } from "../cli-errors.js";
import { fail, failWith, recordOf } from "../cli-failure.js";
import { readOptionalFile } from "../optional-files.js";

/** The fields of a `package.json` that say where a package comes from. */
const Manifest = Schema.Struct({
  version: Schema.optionalKey(Schema.String),
  dependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  devDependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  exports: Schema.optionalKey(Schema.Unknown),
});

/**
 * Imports a module of the application's dependencies.
 * @param root - The application root.
 * @param specifier - The module, such as `relkit/database/server`.
 * @returns The module namespace.
 * @throws CliFailureError when the package is not declared or installed, or lacks the module.
 */
export async function appModule(root: string, specifier: string): Promise<Record<string, any>> {
  return import(pathToFileURL(await modulePath(root, specifier)).href);
}

/** Names a package the application does not have, with the command that adds it. */
function missingPackage(root: string, name: string, problem: string): CliFailureError {
  return failWith(
    {
      code: "RELKIT_DB_DEPENDENCY",
      message: problem,
      fix: {
        text: "Add the package, then run the command again:",
        command: `${packageManagerCommands(projectPackageManager(root)).add} ${name}`,
      },
    },
    2,
  );
}

/**
 * Resolves an ESM subpath of a package the application declares, from the package's `exports`
 * `import` condition: RelKit's packages export no `require` condition, so `require.resolve` cannot.
 * @param root - The application root.
 * @param specifier - The module, such as `relkit/database/server`.
 * @returns The path of its file.
 * @throws CliFailureError when the package is not declared or installed, or lacks the module.
 */
export async function modulePath(root: string, specifier: string): Promise<string> {
  const parts = specifier.split("/");
  const name = parts.slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
  const manifest = await readManifest(join(root, "package.json"));
  if (manifest === undefined) {
    throw fail("RELKIT_PROJECT_REQUIRED", `There is no package.json in ${root}.`, 2);
  } else if ({ ...manifest.dependencies, ...manifest.devDependencies }[name] === undefined) {
    throw missingPackage(root, name, `The application does not declare ${name} in package.json.`);
  }

  const installed = await installedPackage(root, name);
  if (installed === undefined) {
    throw missingPackage(root, name, `${name} is declared in package.json and not installed.`);
  }

  const { folder, version = "of an unknown version", exports } = installed;
  const entry = Schema.is(Entries)(exports) ? exports[`.${specifier.slice(name.length)}`] : exports;
  const file = importedFile(entry);
  if (file === undefined) {
    throw failWith(
      {
        code: "RELKIT_DB_DEPENDENCY_VERSION",
        message: `The installed ${name} ${version} has no ${specifier}, which this version of RelKit loads.`,
        found: `${name} ${version}`,
      },
      2,
    );
  }

  return join(folder, file);
}

const Entries = Schema.Record(Schema.String, Schema.Unknown);

/** What RelKit reads of an installed package. */
type InstalledPackage = typeof Manifest.Type & { readonly folder: string };

async function installedPackage(from: string, name: string): Promise<InstalledPackage | undefined> {
  const folder = join(from, "node_modules", name);
  const manifest = await readManifest(join(folder, "package.json"));
  if (manifest !== undefined) {
    return { ...manifest, folder };
  }

  const parent = dirname(from);

  return parent === from ? undefined : installedPackage(parent, name);
}

async function readManifest(path: string): Promise<typeof Manifest.Type | undefined> {
  const text = await readOptionalFile(path);
  if (text === undefined) {
    return undefined;
  }

  try {
    return Schema.decodeUnknownSync(Manifest)(JSON.parse(text));
  } catch (error) {
    throw failWith(
      {
        code: "RELKIT_PROJECT_MANIFEST_INVALID",
        message: `${path} is not a valid package.json.`,
        causes: [recordOf(error, "RELKIT_PROJECT_MANIFEST_INVALID")],
      },
      2,
    );
  }
}

/** RelKit's packages name the `import` condition; others, such as better-auth, only `default`. */
function importedFile(entry: unknown): string | undefined {
  if (typeof entry === "string") {
    return entry;
  } else if (!Schema.is(Entries)(entry)) {
    return undefined;
  }

  return importedFile(entry["import"]) ?? importedFile(entry["default"]);
}
