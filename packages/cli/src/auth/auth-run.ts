/**
 * One run of the auth worker. `add` and `remove` edit the Better Auth config first; then every
 * action renders the entities from the config's tables. `check` only compares them with the file
 * on disk; the others write the file, register `authEntities` in the database service when it does
 * not yet, and create one migration with `relkit/database/server`. Nothing is ever applied.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative } from "node:path";
import { failWith } from "../cli-failure.js";
import { appModule } from "../database/application-modules.js";
import { listOptionalFolder, readOptionalFile } from "../optional-files.js";
import type { AuthAction, AuthSuccess } from "./auth.schemas.js";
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
import { renderAuthEntities } from "./auth-entities-render.js";
import { diffAuthEntities, readGeneratedAuthEntities, staleMessage } from "./auth-entities-diff.js";
import { authFailure } from "./auth-failure.js";
import { createServiceMigration } from "./auth-migration.js";

/** The arguments the CLI forwarded. */
export interface AuthArgs {
  readonly action: AuthAction;
  readonly plugin?: string;
  readonly database?: string;
}

/** Writes one file and notes its path for a failure after it. */
type WriteFile = (file: string, text: string) => Promise<void>;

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
 * @param write - Writes the edited file.
 * @returns Whether the file changed.
 */
async function editConfig(
  root: string,
  file: string,
  args: AuthArgs,
  write: WriteFile,
): Promise<boolean> {
  if (args.action !== "add" && args.action !== "remove") return false;
  const name = pluginExport(args.plugin ?? "");
  const plugins = await appModule(root, "better-auth/plugins");
  if (!/^[a-z][A-Za-z0-9]*$/u.test(name) || typeof plugins[name] !== "function")
    throw authUsage(`better-auth/plugins exports no plugin "${args.plugin}".`);
  const source = await readFile(file, "utf8");
  if (args.action === "remove" && !hasPlugin(source, name))
    throw authUsage(`${basename(file)} does not enable ${name}().`);
  const next = args.action === "add" ? addPlugin(source, name) : removePlugin(source, name);
  if (next === source) return false;
  await write(file, next);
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
    const entries = await listOptionalFolder(join(root, base));
    for (const entry of entries) {
      const folder = join(root, base, entry.name);
      if (entry.isDirectory() && (await readOptionalFile(authEntitiesFile(folder))) !== undefined)
        return folder;
    }
  }
  return undefined;
}

/**
 * Runs one action.
 * @param root - The application root.
 * @param args - The parsed arguments.
 * @param opening - Told the URL of the database before it is opened.
 * @returns The success result.
 * @throws CliFailureError, which names the files written before the failure.
 */
export async function runAuth(
  root: string,
  args: AuthArgs,
  opening: (url: string | undefined) => void,
): Promise<AuthSuccess> {
  const written: string[] = [];
  const write: WriteFile = async (file, text) => {
    await writeFile(file, text);
    written.push(relative(root, file));
  };
  try {
    return await runAction(root, args, write, opening);
  } catch (error) {
    throw authFailure(error, written);
  }
}

async function runAction(
  root: string,
  args: AuthArgs,
  write: WriteFile,
  opening: (url: string | undefined) => void,
): Promise<AuthSuccess> {
  const check = args.action === "check";
  const config = await findAuthConfig(root);
  const folder = check
    ? ((await generatedFolder(root)) ?? (await findDatabaseFolder(root, args.database)))
    : await findDatabaseFolder(root, args.database);
  // The check has nothing to compare for an application without both; the commands need them.
  if (check && (config === undefined || folder === undefined)) return skipped(root);
  if (config === undefined)
    throw authUsage("The application has no Better Auth config.", {
      text: "Add the auth service first:",
      command: "relkit add auth",
    });
  if (folder === undefined)
    throw authUsage("The application has no database service of relkit/database.", {
      text: "Add one first:",
      command: "relkit add database",
    });
  const configChanged = await editConfig(root, config, args, write);
  const options = await loadAuthOptions(root, config);
  if (options.database !== undefined) {
    if (check) return skipped(root);
    throw authUsage(
      `${basename(config)} sets its own database, so RelKit uses it unchanged and generates nothing.`,
    );
  }
  const output = renderAuthEntities(await authTables(root, options), {
    numericIds: options.advanced?.database?.generateId === "serial",
    configFile: basename(config),
  });
  const file = authEntitiesFile(folder);
  const existing = await readOptionalFile(file);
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
      throw failWith({
        code: "RELKIT_AUTH_ENTITIES_STALE",
        message: staleMessage(basename(config), basename(file), changes),
        where: { file: relative(root, file) },
      });
    return { ...base, registered: false, changes: [] };
  }
  if (existing !== output.source) {
    await mkdir(dirname(file), { recursive: true });
    await write(file, output.source);
  }
  const serviceFile = join(folder, "service.ts");
  const registered = registerAuthEntities(await readFile(serviceFile, "utf8"));
  if (registered !== undefined) await write(serviceFile, registered);
  const name =
    args.action === "add"
      ? `auth_${pluginExport(args.plugin!)}`
      : args.action === "remove"
        ? `auth_remove_${pluginExport(args.plugin!)}`
        : "auth";
  const migration = await createServiceMigration(root, basename(folder), name, opening);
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
