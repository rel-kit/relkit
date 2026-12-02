/**
 * Tells whether the type checker's first pass may have read a file before it was saved. The
 * checker reads the project and only then watches it, so a file saved while that first pass runs
 * is checked as it was and never checked again: the pass reports no error, and the error a
 * developer just saved stays unreported until the file is saved once more.
 */
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { UNWATCHED_PROJECT_DIRECTORIES } from "../commands/dev-watch-tree.js";

/** Most entries one scan visits; a tree beyond it is taken as unchanged. */
const SCAN_ENTRY_LIMIT = 20_000;

/**
 * Lists the files saved after a moment, in the tree the development watcher watches.
 * @param projectRoot - Application root; its `src` directory when there is one, else the root
 *   without dependencies and outputs.
 * @param sinceMs - Epoch milliseconds, the moment the checker was started.
 * @param limit - Most files to list; the scan stops at the first when it is 1.
 * @returns Absolute paths of the files whose modification time is later than that moment.
 */
export function filesSavedSince(projectRoot: string, sinceMs: number, limit = Infinity): string[] {
  let remaining = SCAN_ENTRY_LIMIT;
  const saved: string[] = [];
  const scan = (directory: string): void => {
    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (remaining <= 0 || saved.length >= limit) return;
      remaining -= 1;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!UNWATCHED_PROJECT_DIRECTORIES.has(entry.name)) scan(path);
        continue;
      }
      try {
        if (statSync(path).mtimeMs > sinceMs) saved.push(path);
      } catch {
        // Removed while scanning: nothing to check again.
      }
    }
  };
  const source = join(projectRoot, "src");
  try {
    scan(statSync(source).isDirectory() ? source : projectRoot);
  } catch {
    scan(projectRoot);
  }
  return saved;
}

/**
 * Looks for a file saved after a moment; see `filesSavedSince`.
 * @param projectRoot - Application root.
 * @param sinceMs - Epoch milliseconds.
 * @returns Whether any file's modification time is later than that moment.
 */
export function sourceSavedSince(projectRoot: string, sinceMs: number): boolean {
  return filesSavedSince(projectRoot, sinceMs, 1).length > 0;
}

/**
 * Keeps the files that were not saved again after a moment. A file saved again once the checker
 * watches it is checked by the checker's next pass, so only the others need a new checker.
 * @param paths - Files saved during the checker's first pass.
 * @param sinceMs - Epoch milliseconds, the end of that pass.
 * @returns The files still unchecked; a removed file is not among them.
 */
export function savedOnlyBefore(paths: readonly string[], sinceMs: number): string[] {
  return paths.filter((path) => {
    try {
      return statSync(path).mtimeMs <= sinceMs;
    } catch {
      return false;
    }
  });
}
