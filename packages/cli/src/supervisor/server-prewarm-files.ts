/**
 * What the prewarmed development server imports and how a file is compared, shared by the CLI and
 * the process so that both read the manifest and stamp files the same way.
 */
import { readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";

const RELATIVE_IMPORT = /^import\s[^;]*?from\s+"(\.[^"]*)"/gm;

/**
 * Lists the application modules a generated `runtime.manifest.ts` imports.
 * @param manifest - Absolute path of the manifest.
 * @returns Absolute module paths in import order; none when the manifest cannot be read.
 */
export function manifestModules(manifest: string): readonly string[] {
  let text: string;
  try {
    text = readFileSync(manifest, "utf8");
  } catch {
    return [];
  }

  return [...text.matchAll(RELATIVE_IMPORT)]
    .map((match) => resolve(dirname(manifest), match[1] ?? ""))
    .filter((file) => !file.endsWith(".json"));
}

/**
 * Stamps a file by modification time and size.
 * @param file - Absolute path.
 * @returns `<mtime>:<size>`, or `absent`.
 */
export function fileStamp(file: string): string {
  try {
    const stats = statSync(file);
    return `${stats.mtimeMs}:${stats.size}`;
  } catch {
    return "absent";
  }
}
