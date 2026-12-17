/**
 * The type-check of `relkit dev` keeps its state in `.relkit/cache/typecheck` (task 4.6 of
 * `fast-start-and-build`) unless the project's `tsconfig.json`, itself or through `extends`, sets
 * `incremental` or `composite`; then the project's own setting applies.
 */
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { incrementalTypecheckArguments } from "../../src/compiler/typescript-incremental.js";

const roots: string[] = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/**
 * Makes a project with the given configuration files.
 * @param files - Name to JSON value.
 * @returns Project root.
 */
function project(files: Record<string, unknown>): string {
  const root = mkdtempSync(join(tmpdir(), "relkit-incremental-"));
  roots.push(root);
  for (const [name, value] of Object.entries(files))
    writeFileSync(join(root, name), JSON.stringify(value));
  return root;
}

test("a project without its own state gets a state file under .relkit/cache", () => {
  const root = project({ "tsconfig.json": { compilerOptions: { strict: true } } });
  expect(
    incrementalTypecheckArguments({
      projectRoot: root,
      configPath: join(root, "tsconfig.json"),
      name: "dev",
    }),
  ).toEqual([
    "--incremental",
    "--tsBuildInfoFile",
    join(root, ".relkit", "cache", "typecheck", "dev.tsbuildinfo"),
  ]);
});

test("a project that sets incremental or composite gets nothing", () => {
  for (const option of ["incremental", "composite"]) {
    const root = project({ "tsconfig.json": { compilerOptions: { [option]: true } } });
    expect(
      incrementalTypecheckArguments({
        projectRoot: root,
        configPath: join(root, "tsconfig.json"),
        name: "dev",
      }),
    ).toEqual([]);
  }
});

test("a setting inherited through extends counts as the project's own", () => {
  const root = project({
    "base.json": { compilerOptions: { composite: true } },
    "tsconfig.json": { extends: "./base.json", compilerOptions: { strict: true } },
  });
  expect(
    incrementalTypecheckArguments({
      projectRoot: root,
      configPath: join(root, "tsconfig.json"),
      name: "dev",
    }),
  ).toEqual([]);
});
