/**
 * Moves a staged project's tests from `bun test` to Vitest for npm and pnpm projects, which run on
 * Node and may have no Bun installed. Templates stay written for Bun; this is the one place that
 * rewrites them: the test scripts, the `@types/bun` devDependency, the tsconfig `types` entry and
 * each test file's `bun:test` import. Vitest's `test`, `expect` and `afterAll` take the same calls,
 * so no assertion changes. A template that does not have the expected shape fails creation with
 * `RELKIT_CREATE_TEMPLATE_INVALID` instead of producing a half-converted project.
 */
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { buildCatalogDependency } from "./build-catalog.js";
import { GenerateProjectError } from "./generate-types.js";
import { GeneratorFileSystem } from "./generator-filesystem.js";
import { domainError, domainTry } from "./generator-errors.js";
import { listProjectFilesEffect, replaceOnceEffect } from "./generate-files-utilities.js";
import { ProjectManifest } from "./project-manifest.schemas.js";

/** A project's decoded `package.json`; fields other than its dependency maps are kept as they are. */
export type ProjectManifestFields = typeof ProjectManifest.Type;

/**
 * `vitest.config.ts` of a Node project. `tsconfigPaths` resolves the `@app/*` alias from
 * `tsconfig.json`, as Bun does without configuration.
 */
export const NODE_VITEST_CONFIG = `/** Runs the tests on Node; \`tsconfigPaths\` resolves the \`@app/*\` alias from tsconfig.json. */
import { defineConfig } from "vitest/config";

export default defineConfig({ resolve: { tsconfigPaths: true } });
`;

const BUN_TEST = /^bun test(?= |$)/;
const BUN_IMPORT = 'from "bun:test";';

/**
 * Reads and decodes a staged project's `package.json`.
 * @param path - Manifest path.
 * @returns The decoded manifest in the file's key order, or a domain failure for invalid JSON or
 * field types.
 */
export const readProjectManifestEffect = Effect.fn("ProjectFiles.readManifest")(function* (
  path: string,
) {
  const fs = yield* GeneratorFileSystem;
  const source = yield* fs.readText(path);
  const parsed = yield* domainTry(() => JSON.parse(source) as unknown);
  const decoded = yield* Schema.decodeUnknownEffect(ProjectManifest)(parsed).pipe(
    Effect.mapError(domainError),
  );
  // Decoding lists the declared fields first; spreading over the parsed object keeps the file's order.
  return { ...(parsed as Record<string, unknown>), ...decoded };
});

/**
 * Moves a manifest to Vitest: every `bun test …` script becomes `vitest run …`, and `@types/bun`
 * gives way to `@types/node` and `vitest` at the build catalog's versions, with devDependencies kept
 * sorted. npm projects also get `overrides.vitest`: Vitest's optional peers accept any later Vitest,
 * and npm 10 (Node 22's) crashes in its peer resolution unless every `vitest` peer resolves to it.
 * @param manifest - Template manifest.
 * @param manager - Package manager installing the project.
 * @returns The new manifest, or undefined when there is no `bun test` script or no `@types/bun`.
 */
export function nodeTestManifest(
  manifest: ProjectManifestFields,
  manager: "npm" | "pnpm",
): ProjectManifestFields | undefined {
  const scripts = manifest.scripts ?? {};
  const dev = manifest.devDependencies ?? {};
  if (!BUN_TEST.test(scripts["test"] ?? "") || dev["@types/bun"] === undefined) return undefined;
  const vitest = buildCatalogDependency("vitest");
  const { "@types/bun": _bun, ...rest } = dev;
  const next = { ...rest, "@types/node": buildCatalogDependency("@types/node"), vitest };
  return {
    ...manifest,
    scripts: Object.fromEntries(
      Object.entries(scripts).map(([name, command]) => [
        name,
        command.replace(BUN_TEST, "vitest run"),
      ]),
    ),
    devDependencies: Object.fromEntries(
      Object.entries(next).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)),
    ),
    ...(manager === "npm" ? { overrides: { vitest } } : {}),
  };
}

/**
 * Rewrites one test file's `bun:test` import to `vitest`.
 * @param content - Test file text.
 * @returns The rewritten text, or undefined unless the file imports `bun:test` exactly once and
 * nothing else from `bun:`.
 */
export function nodeTestSource(content: string): string | undefined {
  const first = content.indexOf(BUN_IMPORT);
  if (first < 0 || first !== content.lastIndexOf(BUN_IMPORT)) return undefined;
  const next = content.replace(BUN_IMPORT, 'from "vitest";');
  return /["']bun(?::[^"']*)?["']/.test(next) ? undefined : next;
}

/**
 * Fails creation for a template this transform cannot convert.
 * @param path - File that has an unexpected shape.
 * @returns A failed Effect carrying `RELKIT_CREATE_TEMPLATE_INVALID`.
 */
export function invalidForNode(path: string) {
  return Effect.fail(
    domainError(
      new GenerateProjectError(
        "RELKIT_CREATE_TEMPLATE_INVALID",
        `Template tests cannot run on Node: ${path}`,
      ),
    ),
  );
}

/**
 * Converts the staged project's other files to Vitest: `tsconfig.json`, `vitest.config.ts` and
 * every `tests/**\/*.test.ts` file. `package.json` is the caller's, through {@link nodeTestManifest},
 * so it is written once with the package manager's other settings.
 * @param root - Staged project root.
 * @returns Completion once every file is rewritten; a template-shape failure otherwise.
 */
export const useNodeTestRunnerEffect = Effect.fn("ProjectFiles.nodeTestRunner")(function* (
  root: string,
) {
  const fs = yield* GeneratorFileSystem;
  yield* replaceOnceEffect(join(root, "tsconfig.json"), '"types": ["bun"]', '"types": ["node"]');
  yield* fs.write(join(root, "vitest.config.ts"), NODE_VITEST_CONFIG, { mode: 0o644 });
  const tests = (yield* listProjectFilesEffect(root)).filter(
    (path) => path.startsWith("tests/") && path.endsWith(".test.ts"),
  );
  for (const path of tests) {
    const source = nodeTestSource(yield* fs.readText(join(root, path)));
    if (source === undefined) return yield* invalidForNode(join(root, path));
    yield* fs.write(join(root, path), source);
  }
});
