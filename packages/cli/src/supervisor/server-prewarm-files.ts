/**
 * What the prewarmed development server imports and how a file is compared, shared by the CLI and
 * the process so that both read the manifest and stamp files the same way. Both read only files
 * inside the project: a path from elsewhere is treated as missing.
 */
import { readFileSync, statSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";

const RELATIVE_IMPORT = /^import\s[^;]*?from\s+"(\.[^"]*)"/gm;

/**
 * Resolves a path and keeps it only when it lies inside the project.
 * @param root - Project root.
 * @param file - Path to check.
 * @returns The absolute path, or undefined when it is outside the root.
 */
function insideProject(root: string, file: string): string | undefined {
  const path = resolve(root, file);
  return path.startsWith(resolve(root) + sep) ? path : undefined;
}

/**
 * Lists the application modules a generated `runtime.manifest.ts` imports.
 * @param root - Project root; the manifest and its modules must lie inside it.
 * @param manifest - Path of the manifest.
 * @returns Absolute module paths in import order; none when the manifest cannot be read.
 */
export function manifestModules(root: string, manifest: string): readonly string[] {
  const path = insideProject(root, manifest);
  if (path === undefined) return [];
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return [];
  }

  return [...text.matchAll(RELATIVE_IMPORT)]
    .map((match) => insideProject(root, resolve(dirname(path), match[1] ?? "")))
    .filter((file): file is string => file !== undefined && !file.endsWith(".json"));
}

/**
 * Stamps a project file by modification time and size.
 * @param root - Project root.
 * @param file - Path inside the root.
 * @returns `<mtime>:<size>`, or `absent` when it is missing or outside the root.
 */
export function fileStamp(root: string, file: string): string {
  const path = insideProject(root, file);
  if (path === undefined) return "absent";
  try {
    const stats = statSync(path);
    return `${stats.mtimeMs}:${stats.size}`;
  } catch {
    return "absent";
  }
}
