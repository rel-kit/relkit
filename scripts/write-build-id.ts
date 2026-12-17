/**
 * Writes `build-id` into a package's emitted directory: a SHA-256 over the path and content hash
 * of every emitted file. `relkit` and `@relkit/cli` run it last in their build, and the CLI's
 * cache keys a stored check by it (design D4 of `fast-start-and-build`), so rebuilding a package
 * that a project links from a checkout is a new identity although its version is not.
 *
 * Usage: `bun ../../scripts/write-build-id.ts dist` from the package directory.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

/** File name the CLI reads; it must match `BUILD_ID_FILE` in `packages/cli/src/cache`. */
const BUILD_ID_FILE = "build-id";

/**
 * Lists every file under a directory, the build identity itself excluded.
 * @param root - Emitted directory.
 * @returns Root-relative paths with forward slashes, sorted.
 */
function emittedFiles(root: string): readonly string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .filter((file) => file !== BUILD_ID_FILE)
    .sort();
}

/**
 * Computes and writes the build identity.
 * @param directory - Emitted directory, relative to the working directory.
 * @returns The identity written.
 */
export function writeBuildId(directory: string): string {
  const root = resolve(directory);
  const hash = createHash("sha256");
  for (const file of emittedFiles(root)) {
    const content = createHash("sha256")
      .update(readFileSync(join(root, file)))
      .digest("hex");
    hash.update(`${file} ${content}\n`);
  }
  const identity = hash.digest("hex");
  writeFileSync(join(root, BUILD_ID_FILE), `${identity}\n`);
  return identity;
}

if (import.meta.main) writeBuildId(process.argv[2] ?? "dist");
