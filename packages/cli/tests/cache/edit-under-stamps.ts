/**
 * Edits the minimal fixture's handler so that only its content changes: its size and its
 * modification time stay, so the stamps of the last `relkit check` still hold and only the
 * starter's content lookup sees the change.
 */
import { readFile, stat, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** The handler file of the minimal fixture. */
export const HANDLER = "src/hello/functions/hello.function.ts";

/**
 * Replaces `Hello, ` in the handler, keeping its size and modification time.
 * @param root - Project root.
 * @param greeting - Seven characters.
 */
export async function editUnderStamps(root: string, greeting: string) {
  const file = join(root, HANDLER);
  const before = await stat(file);
  const source = await readFile(file, "utf8");
  await writeFile(file, source.replace("Hello, ", greeting));
  await utimes(file, before.atime, before.mtime);
}
