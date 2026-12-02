/** Finds and imports an application's TypeScript sources on Bun and on Node. */
import { existsSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { register } from "node:module";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";

/** Whether this process runs on Bun. */
export const onBun = typeof process.versions.bun === "string";

let registered = false;
let copies = 0;

/**
 * Lists the TypeScript files below a directory.
 * @param directory - Directory to walk; a missing one has no files.
 * @returns Paths relative to it with forward slashes, sorted.
 */
export function sourceFiles(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => join(entry.parentPath, entry.name).slice(directory.length + 1))
    .map((path) => path.replaceAll(sep, "/"))
    .sort();
}

/**
 * Imports one TypeScript source. Node resolves and strips it with the CLI's hooks, which this
 * registers once for the process; Bun needs none.
 * @param path - Absolute source path.
 * @param fresh - Evaluates the module again instead of reusing an earlier evaluation.
 * @returns The module's exports.
 */
export async function importSource(path: string, fresh = false): Promise<Record<string, unknown>> {
  if (!onBun && !registered) {
    registered = true;
    const tooling = import.meta.resolve("@relkit/cli/tooling");
    register(new URL("./runtime/node/typescript-hooks.js", tooling));
  }
  const url = pathToFileURL(path);
  if (fresh) url.searchParams.set("relkit-test", String((copies += 1)));
  return (await import(url.href)) as Record<string, unknown>;
}

/**
 * Reads one JSON file.
 * @param path - Absolute path.
 * @returns Its parsed value.
 */
export async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, "utf8"));
}
