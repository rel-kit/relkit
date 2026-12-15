/**
 * The incremental flags `relkit check` and `relkit build` give the project's compiler (design
 * D10): a state file per mode in `.relkit/cache/typecheck`, none without a mode, and none when
 * the project's `tsconfig.json` sets `incremental` or `composite` itself. The flags sit between
 * `--noEmit` and the output format, as the compiler reads them.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { compilerState } from "../../src/compiler/project-typecheck.js";
import { compilerArguments } from "../../src/compiler/typescript-compiler.js";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

/**
 * Creates a project with one `tsconfig.json`.
 * @param options - Its compiler options.
 * @returns The project root.
 */
async function project(options: Readonly<Record<string, boolean>>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "relkit-typecheck-state-"));
  roots.push(root);
  await writeFile(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: options }));
  return root;
}

describe("compilerState", () => {
  it("names a state file per mode in the cache", async () => {
    const root = await project({ strict: true });
    expect(compilerState(root, "production")).toEqual([
      "--incremental",
      "--tsBuildInfoFile",
      join(root, ".relkit/cache/typecheck/production.tsbuildinfo"),
    ]);
  });

  it("passes nothing without a mode", async () => {
    const root = await project({ strict: true });
    expect(compilerState(root, undefined)).toEqual([]);
  });

  it.each(["incremental", "composite"])("passes nothing when the project sets %s", async (name) => {
    const root = await project({ [name]: true });
    expect(compilerState(root, "development")).toEqual([]);
  });

  it("places the flags before the output format", () => {
    expect(compilerArguments("tsconfig.json", ["--incremental"])).toEqual([
      "-p",
      "tsconfig.json",
      "--noEmit",
      "--incremental",
      "--pretty",
      "false",
    ]);
  });
});
