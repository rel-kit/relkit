/**
 * One run of the auth worker. `add` and `remove` edit the Better Auth config first; then every
 * action renders the entities from the config's tables. `check` only compares them with the file
 * on disk; the others write the file, register `authEntities` in the database service when it does
 * not yet, and create one migration with `relkit/database/migrations`. Nothing is ever applied.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative } from "node:path";
import { appModule } from "../database/migrate-application.js";
import { AuthCommandFailure, type AuthAction, type AuthSuccess } from "./auth.schemas.js";
import {
  authEntitiesFile,
  authTables,
  authUsage,
  findAuthConfig,
  findDatabaseFolder,
  loadAuthOptions,
  registerAuthEntities,
} from "./auth-application.js";
import { addPlugin, hasPlugin, pluginExport, removePlugin } from "./auth-config-edit.js";
import { AuthFieldUnsupportedError, renderAuthEntities } from "./auth-entities-render.js";
import { diffAuthEntities, readGeneratedAuthEntities, staleMessage } from "./auth-entities-diff.js";
import { createServiceMigration } from "./auth-migration.js";

/** The arguments the CLI forwarded. */
export interface AuthArgs {
  readonly action: AuthAction;
  readonly plugin?: string;
  readonly database?: string;
}

const COMMAND = {
  generate: "auth generate",
  add: "add auth",
  remove: "remove auth",
  check: "auth check",
} as const;

/**
 * Edits the config for `add` and `remove`.
 * @param root - The application root.
 * @param file - The config file.
 * @param args - The action and plugin.
 * @returns Whether the file changed.
 */
async function editConfig(root: string, file: string, args: AuthArgs): Promise<boolean> {
  if (args.action !== "add" && args.action !== "remove") return false;
  const name = pluginExport(args.plugin ?? "");
  const plugins = await appModule(root, "better-auth/plugins", "better-auth");
  if (!/^[a-z][A-Za-z0-9]*$/u.test(name) || typeof plugins[name] !== "function")
    throw authUsage(`better-auth/plugins exports no plugin "${args.plugin}".`);
  const source = await readFile(file, "utf8");
  if (args.action === "remove" && !hasPlugin(source, name))
    throw authUsage(`${basename(file)} does not enable ${name}().`);
  const next = args.action === "add" ? addPlugin(source, name) : removePlugin(source, name);
  if (next === source) return false;
  await writeFile(file, next);
  return true;
}

/** The check's result when there is nothing to compare. */
const skipped = (_root: string): AuthSuccess => ({
  ok: true,
  command: "auth check",
  config: "",
  entities: "",
  configChanged: false,
  registered: false,
  changes: [],
});

/**
 * The database service folder that already holds a generated file, when one does.
 * @param root - The application root.
 * @returns The folder.
 */
async function generatedFolder(root: string): Promise<string | undefined> {
  for (const base of ["src/services", "src"]) {
    const entries = await readdir(join(root, base), { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const folder = join(root, base, entry.name);
      if (
        entry.isDirectory() &&
        (await readFile(authEntitiesFile(folder), "utf8").catch(() => undefined)) !== undefined
      )
        return folder;
    }
  }
  return undefined;
}

/**
 * Runs one action.
 * @param root - The application root.
 * @param args - The parsed arguments.
 * @returns The success result.
 * @throws AuthCommandFailure for a usage, configuration or stale-file failure.
 */
export async function runAuth(root: string, args: AuthArgs): Promise<AuthSuccess> {
  const check = args.action === "check";
  const config = await findAuthConfig(root);
  const folder = check
    ? ((await generatedFolder(root)) ?? (await findDatabaseFolder(root, args.database)))
    : await findDatabaseFolder(root, args.database);
  // The check has nothing to compare for an application without both; the commands need them.
  if (check && (config === undefined || folder === undefined)) return skipped(root);
  if (config === undefined)
    throw authUsage("The application has no Better Auth config: run relkit add auth first.");
  if (folder === undefined)
    throw authUsage(
      "The application has no database service of relkit/database: run relkit add database first.",
    );
  const configChanged = await editConfig(root, config, args);
  const options = await loadAuthOptions(config);
  if (options.database !== undefined) {
    if (check) return skipped(root);
    throw authUsage(
      `${basename(config)} sets its own database, so RelKit uses it unchanged and generates nothing.`,
    );
  }
  let output;
  try {
    output = renderAuthEntities(await authTables(root, options), {
      numericIds: options.advanced?.database?.generateId === "serial",
      configFile: basename(config),
    });
  } catch (error) {
    if (error instanceof AuthFieldUnsupportedError)
      throw new AuthCommandFailure({ code: error.code, exitCode: 2, message: error.message });
    throw error;
  }
  const file = authEntitiesFile(folder);
  const existing = await readFile(file, "utf8").catch(() => undefined);
  const before = existing === undefined ? undefined : readGeneratedAuthEntities(existing);
  const changes = diffAuthEntities(before?.entities ?? [], output.entities);
  const base = {
    ok: true as const,
    command: COMMAND[args.action],
    config: relative(root, config),
    entities: relative(root, file),
    ...(args.plugin === undefined ? {} : { plugin: args.plugin }),
    configChanged,
  };
  if (args.action === "check") {
    if (before?.hash !== output.hash)
      throw new AuthCommandFailure({
        code: "RELKIT_AUTH_ENTITIES_STALE",
        exitCode: 1,
        message: staleMessage(basename(config), basename(file), changes),
      });
    return { ...base, registered: false, changes: [] };
  }
  if (existing !== output.source) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, output.source);
  }
  const serviceFile = join(folder, "service.ts");
  const registered = registerAuthEntities(await readFile(serviceFile, "utf8"));
  if (registered !== undefined) await writeFile(serviceFile, registered);
  const name =
    args.action === "add"
      ? `auth_${pluginExport(args.plugin!)}`
      : args.action === "remove"
        ? `auth_remove_${pluginExport(args.plugin!)}`
        : "auth";
  const migration = await createServiceMigration(root, basename(folder), name);
  const destructive = changes.some(
    (change) => change.change === "removed" || change.fields.some((field) => field.startsWith("-")),
  );
  return {
    ...base,
    registered: registered !== undefined,
    changes,
    ...(migration === undefined ? {} : { migration }),
    ...(args.action === "remove" ? { destructive } : {}),
  };
}
