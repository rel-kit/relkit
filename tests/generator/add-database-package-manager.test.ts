/**
 * The database `relkit add database` and `relkit add auth` create is a `relkit/database` service
 * under every package manager: the project gets no dependency patch, no `patches` folder and no
 * `pnpm-workspace.yaml` entry for one.
 */
import { expect } from "bun:test";
import { lstat, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { add, addTest as test, project, registerAddCleanup } from "./add-acceptance-fixture.js";

registerAddCleanup();

/**
 * Creates the minimal project for one manager and adds a database to it.
 * @param packageManager - `packageManager` field value of the project.
 * @param args - The add arguments.
 * @returns Project root, manifest after the add, and the add result.
 */
async function addDatabase(packageManager: string, args: readonly string[]) {
  const root = await project("minimal");
  const path = join(root, "package.json");
  const authored = JSON.parse(await readFile(path, "utf8"));
  await writeFile(path, `${JSON.stringify({ ...authored, packageManager }, null, 2)}\n`);
  const result = await add(root, [...args]);
  return { root, manifest: JSON.parse(await readFile(path, "utf8")), result };
}

/**
 * Reads a project file when it exists.
 * @param path - Absolute path.
 * @returns Its text, or undefined.
 */
function optional(path: string) {
  return lstat(path).then(
    () => readFile(path, "utf8"),
    () => undefined,
  );
}

for (const packageManager of ["npm@11.19.1", "pnpm@11.1.0", "bun@1.3.10"])
  for (const args of [
    ["database", "--no-install"],
    ["auth", "--database-dialect", "sqlite", "--no-install"],
  ])
    test(`relkit add ${args[0]} in a ${packageManager} project declares no dependency patch`, async () => {
      const { root, manifest } = await addDatabase(packageManager, args);
      expect(manifest.patchedDependencies).toBeUndefined();
      expect(await optional(join(root, "patches"))).toBeUndefined();
      expect((await optional(join(root, "pnpm-workspace.yaml"))) ?? "").not.toContain(
        "patchedDependencies",
      );
      expect(await optional(join(root, "src/services/database/service.ts"))).toContain(
        "defineDatabase",
      );
    }, 60_000);
