/**
 * `relkit/agents/adapter` (design D20) and the per-file `relkit/agents/<file>` paths it replaces.
 * Each deprecated path still resolves through the export map and gives the same values, by identity,
 * and the same declared names as the module it pointed at before; the adapter gives them too. The
 * paths and modules are read from the built package, so run `tsc -b` in `packages/relkit` first.
 * The sixteen paths are written in a few places the CLI cannot share; they must all agree.
 */
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as ts from "relkit-typescript";
import { AGENT_SUBPATHS } from "../../packages/cli/src/compiler/check-probes/agent-subpath-deprecation.ts";
import { agentAdapterFiles, deprecatedExports } from "../../scripts/first-party-exports.ts";

const relkit = resolve(import.meta.dir, "../../packages/relkit");
const manifest = JSON.parse(readFileSync(resolve(relkit, "package.json"), "utf8")) as {
  readonly exports: Record<string, { readonly types: string; readonly import: string }>;
};
const deprecated = Object.entries(manifest.exports)
  .filter(([, target]) => target.import.startsWith("./dist/agents/deprecated/"))
  .map(([key, target]) => ({
    specifier: `relkit${key.slice(1)}`,
    file: target.import.slice("./dist/agents/deprecated/".length, -".js".length),
  }));

/** Names a declaration file exports, values and types alike. */
function declaredNames(program: ts.Program, file: string): string[] {
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(file)!;
  return checker
    .getExportsOfModule(checker.getSymbolAtLocation(source)!)
    .map((symbol) => symbol.name)
    .sort();
}

describe("relkit/agents/adapter", () => {
  test("the sixteen per-file paths that only integrations import point at re-exports", () => {
    expect(deprecated.length).toBe(16);
    expect(manifest.exports["./agents/adapter"]?.import).toBe("./dist/agents/adapter.js");
    for (const key of Object.keys(manifest.exports))
      expect(key.split("/")).not.toContain("internal");
  });

  test("each path resolves to the same values as before and as the adapter", async () => {
    const adapter = await import("relkit/agents/adapter");
    for (const { specifier, file } of deprecated) {
      const path = (await import(specifier)) as Record<string, object>;
      const before = (await import(
        pathToFileURL(resolve(relkit, `dist/agents/${file}.js`)).href
      )) as Record<string, object>;
      expect(Object.keys(path).sort(), specifier).toEqual(Object.keys(before).sort());
      for (const name of Object.keys(before)) {
        expect(path[name], `${specifier} ${name}`).toBe(before[name]!);
        expect(Reflect.get(adapter, name), `relkit/agents/adapter ${name}`).toBe(before[name]!);
      }
    }
  });

  test("each path declares the same names as before, and the adapter declares them all", () => {
    const files = deprecated.flatMap(({ file }) => [
      resolve(relkit, `dist/agents/${file}.d.ts`),
      resolve(relkit, `dist/agents/deprecated/${file}.d.ts`),
    ]);
    const adapterFile = resolve(relkit, "dist/agents/adapter.d.ts");
    const program = ts.createProgram([...files, adapterFile], {
      noEmit: true,
      skipLibCheck: true,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
    });
    const adapterNames = new Set(declaredNames(program, adapterFile));
    for (const { specifier, file } of deprecated) {
      const before = declaredNames(program, resolve(relkit, `dist/agents/${file}.d.ts`));
      const path = declaredNames(program, resolve(relkit, `dist/agents/deprecated/${file}.d.ts`));
      expect(path, specifier).toEqual(before);
      for (const name of before) expect(adapterNames.has(name), name).toBe(true);
    }
    // Building a TypeScript program over every declaration file takes about 7 s in CI containers.
  }, 30_000);

  test("the probe, the export notes, the export map, the adapter and the shims name the same paths", () => {
    const expected = [...AGENT_SUBPATHS].sort();
    const notes = [...deprecatedExports]
      .filter(([, instead]) => instead === "relkit/agents/adapter")
      .map(([path]) => path);
    const adapterSource = readFileSync(resolve(relkit, "src/agents/adapter.ts"), "utf8");
    const reexported = [...adapterSource.matchAll(/^export \* from "\.\/(.+)\.js";$/gm)].map(
      (match) => match[1]!,
    );
    const shims = readdirSync(resolve(relkit, "src/agents/deprecated")).map((name) =>
      name.slice(0, -".ts".length),
    );
    const asPaths = (files: readonly string[]) =>
      files.map((file) => `relkit/agents/${file}`).sort();
    expect(expected.length).toBe(16);
    expect(asPaths(agentAdapterFiles)).toEqual(expected);
    expect(notes.sort()).toEqual(expected);
    expect(deprecated.map(({ specifier }) => specifier).sort()).toEqual(expected);
    expect(asPaths(reexported)).toEqual(expected);
    expect(asPaths(shims)).toEqual(expected);
  });
});
