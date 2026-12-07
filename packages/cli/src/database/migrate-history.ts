/**
 * Checks a service's migration folder before a run touches the database: every migration file
 * must load and export a migration class, and the snapshot, when there is one, must be JSON. A
 * folder that fails is `RELKIT_DB_HISTORY` (exit 2), so a broken file is never half-applied.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { MigrateFailure } from "./migrate.schemas.js";

/** A migration file: TypeScript or JavaScript, not a declaration. */
const MIGRATION_FILE = /^(?!.*\.d\.ts$).+\.(?:ts|js)$/;

/**
 * Loads every migration file of a folder.
 * @param folder - The service's migration folder.
 * @param relative - The folder as the message shows it.
 * @returns Each migration's name and class, in order; none when the folder does not exist.
 * @throws MigrateFailure `RELKIT_DB_HISTORY` naming the first file that does not load.
 */
export async function preflightHistory(
  folder: string,
  relative: string,
): Promise<{ name: string; class: new (...args: never[]) => object }[]> {
  const files = (await readdir(folder).catch(() => [] as string[])).filter((file) =>
    MIGRATION_FILE.test(file),
  );
  const fail = (what: string) =>
    new MigrateFailure({
      code: "RELKIT_DB_HISTORY",
      exitCode: 2,
      message: `Migration history in ${relative} is unreadable: ${what}. Restore the file from version control; never edit a migration that has been applied.`,
    });
  const list: { name: string; class: new (...args: never[]) => object }[] = [];
  for (const file of files.sort()) {
    let module: Record<string, unknown>;
    try {
      module = (await import(pathToFileURL(join(folder, file)).href)) as Record<string, unknown>;
    } catch {
      throw fail(`${file} does not load`);
    }
    const exported = Object.values(module).find(
      (value) => typeof value === "function" && typeof value.prototype?.up === "function",
    );
    if (exported === undefined) throw fail(`${file} exports no migration class`);
    list.push({
      name: file.replace(/\.(?:ts|js)$/, ""),
      class: exported as new (...args: never[]) => object,
    });
  }
  const snapshot = await readFile(join(folder, ".snapshot.json"), "utf8").catch(() => undefined);
  if (snapshot !== undefined) {
    try {
      JSON.parse(snapshot);
    } catch {
      throw fail(".snapshot.json is not JSON");
    }
  }
  return list;
}
