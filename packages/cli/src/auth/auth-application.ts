/**
 * What the auth commands find in an application, inside the worker: the Better Auth config file
 * (`better-auth.ts` beside an auth service), its instance's options and tables, and the folder of
 * the database service the generated entities belong to. The tables come from the application's own
 * `better-auth`, so they match the release it runs.
 */
import { basename, dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import type { FailureFix } from "relkit/diagnostics/failure";
import type { CliFailureError } from "../cli-errors.js";
import { failWith } from "../cli-failure.js";
import { appModule } from "../database/application-modules.js";
import { listOptionalFolder, readOptionalFile } from "../optional-files.js";
import { applicationFailure } from "../supervisor/application-failure.js";
import type { AuthTable } from "./auth-entities.types.js";

const CONFIG = "RELKIT_AUTH_CONFIG";

/**
 * A usage or configuration failure (exit 2).
 * @param message - What is wrong, in one sentence.
 * @param fix - The next step, when the message has one of its own.
 * @returns The failure.
 */
export function authUsage(message: string, fix?: FailureFix): CliFailureError {
  return failWith({ code: CONFIG, message, ...(fix === undefined ? {} : { fix }) }, 2);
}

/** The service folders: `src/services/<name>` and `src/<name>`. */
async function serviceFolders(root: string): Promise<string[]> {
  const folders: string[] = [];
  for (const base of [join(root, "src/services"), join(root, "src")]) {
    const entries = await listOptionalFolder(base);
    for (const entry of entries)
      if (entry.isDirectory() && !["services", "routes", "platform"].includes(entry.name))
        folders.push(join(base, entry.name));
  }
  return folders;
}

/**
 * Finds the Better Auth config file.
 * @param root - The application root.
 * @returns Its path, or undefined when the application has none.
 * @throws CliFailureError when there are several.
 */
export async function findAuthConfig(root: string): Promise<string | undefined> {
  const found: string[] = [];
  for (const folder of await serviceFolders(root)) {
    const file = join(folder, "better-auth.ts");
    if ((await readOptionalFile(file)) !== undefined) found.push(file);
  }
  if (found.length > 1)
    throw authUsage(
      `The application has several Better Auth configs (${found.map((file) => relative(root, file)).join(", ")}); keep one.`,
    );
  return found[0];
}

/**
 * Finds the folder of the `relkit/database` service, by reading `service.ts` without loading it.
 * @param root - The application root.
 * @param requested - `--database`.
 * @returns The folder, or undefined when the application has no such service.
 * @throws CliFailureError when several match and none is requested.
 */
export async function findDatabaseFolder(
  root: string,
  requested: string | undefined,
): Promise<string | undefined> {
  const found: string[] = [];
  for (const folder of await serviceFolders(root)) {
    const text = (await readOptionalFile(join(folder, "service.ts"))) ?? "";
    if (/\bdefineDatabase\s*\(/u.test(text) && /["']relkit\/database["']/u.test(text))
      found.push(folder);
  }
  if (requested !== undefined) {
    const match = found.find((folder) => basename(folder) === requested);
    if (match === undefined)
      throw authUsage(`No database service "${requested}" declared with defineDatabase.`);
    return match;
  }
  if (found.length > 1)
    throw authUsage(
      `The application has several database services (${found.map((folder) => basename(folder)).join(", ")}): pass --database <service>.`,
    );
  return found[0];
}

/** The parts of a Better Auth instance's options the generator reads. */
export interface AuthConfigOptions {
  readonly database?: unknown;
  readonly advanced?: { readonly database?: { readonly generateId?: unknown } };
}

/**
 * Loads the config file and reads its instance's options.
 * @param root - The application root.
 * @param file - The config file.
 * @returns The options.
 * @throws CliFailureError when the file exports no Better Auth instance.
 */
export async function loadAuthOptions(root: string, file: string): Promise<AuthConfigOptions> {
  let module: Record<string, unknown>;
  try {
    module = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
  } catch (error) {
    throw failWith(
      {
        code: CONFIG,
        message: `${relative(root, file)} could not be loaded.`,
        causes: [applicationFailure(error, root)],
      },
      2,
    );
  }
  const instance = Object.values(module).find(
    (value): value is { options: AuthConfigOptions } =>
      value !== null &&
      typeof value === "object" &&
      "options" in value &&
      "handler" in value &&
      typeof (value as { handler: unknown }).handler === "function",
  );
  if (instance === undefined)
    throw authUsage(`${basename(file)} must export the instance betterAuth({ ... }) returns.`);
  return instance.options;
}

/**
 * The tables Better Auth needs for the options, from the application's own `better-auth`.
 * @param root - The application root.
 * @param options - The instance's options.
 * @returns `getAuthTables(options)`.
 */
export async function authTables(
  root: string,
  options: AuthConfigOptions,
): Promise<Record<string, AuthTable>> {
  const { getAuthTables } = await appModule(root, "better-auth/db");
  return getAuthTables(options) as Record<string, AuthTable>;
}

/**
 * Registers the generated entities in the database service when it does not yet: imports
 * `authEntities` and spreads it first in `entities`.
 * @param serviceFile - The database service's `service.ts`.
 * @returns The new text, or undefined when it already registers them.
 * @throws CliFailureError when `entities: {` cannot be found.
 */
export function registerAuthEntities(source: string): string | undefined {
  if (/\bauthEntities\b/u.test(source)) return undefined;
  const entities = /entities\s*:\s*\{/u.exec(source);
  if (entities === null)
    throw authUsage(
      "The database service has no `entities: { ... }` to register the auth entities in; add `...authEntities` to it.",
    );
  const at = entities.index + entities[0].length;
  const withSpread = `${source.slice(0, at)} ...authEntities,${source.slice(at)}`;
  const imports = [...withSpread.matchAll(/^import[^;]*;\n/gmu)];
  const last = imports.at(-1);
  const position = last === undefined ? 0 : last.index + last[0].length;
  return `${withSpread.slice(0, position)}import { authEntities } from "./entities/auth.entities.js";\n${withSpread.slice(position)}`;
}

/** The generated file of a database service folder. */
export const authEntitiesFile = (folder: string) => join(folder, "entities", "auth.entities.ts");

/** The application-relative form of a path, for messages. */
export const shown = (root: string, file: string) => relative(root, file) || dirname(file);
