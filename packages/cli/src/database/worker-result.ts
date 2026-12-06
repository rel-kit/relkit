/**
 * The result file of a migration worker: the parent stages a private temporary directory and the
 * worker writes only `result.json` inside it, after checking that the path is that directory and
 * no symlink leads out of it.
 */
import { realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";

/**
 * Accepts only the fixed result filename in a direct, non-symlink owned temporary directory.
 * @param path - The result path the parent passed.
 * @returns The canonical directory to write `result.json` in.
 * @throws Error for any other path.
 */
export async function resultDirectory(path: string | undefined): Promise<string> {
  if (!path) throw new Error("Missing owned migration result path");
  const temporary = resolve(tmpdir());
  const candidate = resolve(path);
  if (!candidate.startsWith(temporary + sep)) throw new Error("Result must be temporary");
  const directory = dirname(candidate);
  if (
    dirname(directory) !== temporary ||
    !basename(directory).startsWith("relkit-db-migrate-") ||
    basename(candidate) !== "result.json"
  )
    throw new Error("Invalid owned migration result path");
  const canonicalTemporary = await realpath(temporary);
  const canonicalDirectory = await realpath(directory);
  if (
    !canonicalDirectory.startsWith(canonicalTemporary + sep) ||
    canonicalDirectory !== join(canonicalTemporary, basename(directory))
  )
    throw new Error("Result directory must not escape through a symlink");
  return canonicalDirectory;
}
