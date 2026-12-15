/**
 * The development generation kept in `.relkit/cache/generation` (task 4.1 of
 * `fast-start-and-build`): an unchanged restart writes none of its files, a kept file that was
 * edited or a damaged index is written again, reuse leaves the framework links in place and marks
 * the generation as used, and the project moved to another directory answers as it did.
 */
import { expect, test } from "bun:test";
import { lstat, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";
import { bodyWhen, startDev } from "./dev-start-fixture.js";

registerCommandCleanup();

/**
 * Lists the kept files with their modification times; framework links, the index and the
 * records of the stages that link a generation aside.
 * @param root - Project root.
 * @returns Path and time per file.
 */
async function keptFiles(root: string): Promise<Record<string, number>> {
  const base = join(root, ".relkit", "cache", "generation");
  const times: Record<string, number> = {};
  // A recursive listing would walk into the framework links under `node_modules`.
  const walk = async (directory: string): Promise<void> => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (["node_modules", "files.json", "stages"].includes(entry.name)) continue;
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) times[path.slice(base.length)] = (await stat(path)).mtimeMs;
    }
  };
  await walk(base);
  return times;
}

/**
 * Starts `relkit dev`, reads one response and stops.
 * @param root - Project root.
 * @returns The response body.
 */
async function startOnce(root: string): Promise<string> {
  const dev = await startDev(root);
  const body = await bodyWhen(dev.url, "/hello/ada", (text) => text.includes("Hello"));
  await dev.stop();
  return body;
}

test("an unchanged restart reuses the kept generation and an edited one is written again", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const body = await startOnce(root);
  await startOnce(root);
  const before = await keptFiles(root);
  expect(Object.keys(before).some((path) => path.endsWith("/server/index.ts"))).toBe(true);

  const generation = join(
    root,
    ".relkit",
    "cache",
    "generation",
    Object.keys(before)[0]!.split("/")[1]!,
  );
  const index = join(generation, "files.json");
  const link = join(generation, "server", "node_modules", "effect");
  const [indexBefore, linkBefore] = [await stat(index), await lstat(link)];

  expect(await startOnce(root)).toBe(body);
  expect(await keptFiles(root)).toEqual(before);
  // Reuse marks the generation as used, and leaves the links a running server imports through.
  expect((await stat(index)).mtimeMs).toBeGreaterThan(indexBefore.mtimeMs);
  expect((await lstat(link)).ino).toBe(linkBefore.ino);

  // A damaged index is a generation to write again, not a failed start.
  await writeFile(index, "null\n");
  expect(await startOnce(root)).toBe(body);
  expect(typeof JSON.parse(await readFile(index, "utf8"))).toBe("object");
  expect(JSON.parse(await readFile(index, "utf8"))).not.toBeNull();

  const entry = Object.keys(before).find((path) => path.endsWith("/server/index.ts"))!;
  const path = join(root, ".relkit", "cache", "generation", entry);
  const original = await readFile(path, "utf8");
  await writeFile(path, `${original}\nthrow new Error("edited");\n`);
  expect(await startOnce(root)).toBe(body);
  expect(await readFile(path, "utf8")).toBe(original);

  // The original is gone while the moved project starts, so nothing can lead back to it.
  const moved = `${root}-moved`;
  await rename(root, moved);
  try {
    expect(await startOnce(moved)).toBe(body);
  } finally {
    await rename(moved, root);
  }
}, 300_000);
