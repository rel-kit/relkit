/**
 * Reads files and folders that need not be there. Only what the operating system calls absent counts
 * as none: a file that is there and cannot be read fails, since taken for absent it would be hidden.
 */
import type { Dirent } from "node:fs";
import { readdir, readFile } from "node:fs/promises";

/**
 * Reads a text file that may be absent.
 * @param path - The file.
 * @returns Its text, or undefined without the file.
 */
export function readOptionalFile(path: string): Promise<string | undefined> {
  return readFile(path, "utf8").catch(absentAs(undefined));
}

/**
 * Lists a folder that may be absent.
 * @param path - The folder.
 * @returns Its entries, or none without the folder.
 */
export function listOptionalFolder(path: string): Promise<readonly Dirent[]> {
  return readdir(path, { withFileTypes: true }).catch(absentAs([]));
}

function absentAs<Value>(value: Value) {
  return (error: NodeJS.ErrnoException): Value => {
    if (error.code !== "ENOENT") {
      throw error;
    }

    return value;
  };
}
