/**
 * Checks a service's migration folder before a run touches the database: every migration file
 * must load and export a migration class, and the snapshot, when there is one, must be JSON. A
 * folder that fails is `RELKIT_DB_HISTORY` (exit 2), so a broken file is never half-applied.
 */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Failure } from "relkit/diagnostics/failure";
import type { CliFailureError } from "../cli-errors.js";
import { failWith, recordOf } from "../cli-failure.js";
import { listOptionalFolder, readOptionalFile } from "../optional-files.js";

const HISTORY = "RELKIT_DB_HISTORY";

/** A migration file: TypeScript or JavaScript, not a declaration. */
const MIGRATION_FILE = /^(?!.*\.d\.ts$).+\.(?:ts|js)$/;

/**
 * Loads every migration file of a folder.
 * @param folder - The service's migration folder.
 * @param relative - The folder as the message shows it.
 * @returns Each migration's name and class, in order; none when the folder does not exist.
 * @throws CliFailureError `RELKIT_DB_HISTORY` naming the first file that does not load.
 */
export async function preflightHistory(
  folder: string,
  relative: string,
): Promise<{ name: string; class: new (...args: never[]) => object }[]> {
  const files = await migrationFiles(folder);
  const broken = (file: string, what: string, causes?: readonly Failure[]) =>
    brokenHistory(join(relative, file), what, causes);
  const list: { name: string; class: new (...args: never[]) => object }[] = [];
  for (const file of files) {
    let module: Record<string, unknown>;
    try {
      module = (await import(pathToFileURL(join(folder, file)).href)) as Record<string, unknown>;
    } catch (error) {
      throw broken(file, "could not be loaded", [recordOf(error, HISTORY)]);
    }
    const exported = Object.values(module).find(
      (value) => typeof value === "function" && typeof value.prototype?.up === "function",
    );
    if (exported === undefined) throw broken(file, "exports no migration class");
    list.push({
      name: withoutExtension(file),
      class: exported as new (...args: never[]) => object,
    });
  }
  const snapshot = await readOptionalFile(join(folder, ".snapshot.json"));
  if (snapshot !== undefined) {
    try {
      JSON.parse(snapshot);
    } catch (error) {
      throw broken(".snapshot.json", "is not valid JSON", [recordOf(error, HISTORY)]);
    }
  }
  return list;
}

/**
 * Lists the migrations of a folder without loading them.
 * @param folder - The service's migration folder.
 * @returns Their names, in order; none when the folder does not exist.
 */
export async function migrationNames(folder: string): Promise<readonly string[]> {
  return (await migrationFiles(folder)).map(withoutExtension);
}

async function migrationFiles(folder: string): Promise<readonly string[]> {
  const entries = await listOptionalFolder(folder);

  return entries
    .map(({ name }) => name)
    .filter((name) => MIGRATION_FILE.test(name))
    .sort();
}

function withoutExtension(file: string): string {
  return file.replace(/\.(?:ts|js)$/, "");
}

/** Names the file that stops a run before it touches the database. */
function brokenHistory(
  file: string,
  what: string,
  causes: readonly Failure[] = [],
): CliFailureError {
  return failWith(
    {
      code: HISTORY,
      message: `The migration file ${file} ${what}.`,
      where: { file },
      ...(causes.length === 0 ? {} : { causes }),
    },
    2,
  );
}

/**
 * Tells whether a migration asks to run outside a transaction, where a failure undoes nothing.
 * @param migration - The class the file exports.
 * @returns Whether it opts out of the transaction.
 */
export function leavesTransaction(migration: new (...args: never[]) => object): boolean {
  const { isTransactional }: { isTransactional?: () => boolean } = migration.prototype;

  return isTransactional?.call(migration.prototype) === false;
}
