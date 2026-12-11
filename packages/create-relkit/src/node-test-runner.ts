/**
 * Moves a staged project's tests from `bun test` to Vitest for npm and pnpm projects, which run on
 * Node and may have no Bun installed. Templates stay written for Bun; this is the one place that
 * rewrites them: the test scripts, the `@types/bun` devDependency, the tsconfig `types` entry and
 * each test file's `bun:test` import. Vitest's `test`, `expect` and `afterAll` take the same calls,
 * so no assertion changes. A template that does not have the expected shape fails creation with
 * `RELKIT_CREATE_TEMPLATE_INVALID` instead of producing a half-converted project.
 */
import { join } from "node:path";
import { Effect } from "effect";
import { GenerateProjectError } from "./generate-types.js";
import { GeneratorFileSystem } from "./generator-filesystem.js";
import { domainError } from "./generator-errors.js";
import { listProjectFilesEffect, replaceOnceEffect } from "./generate-files-utilities.js";

/** Vitest version Node projects pin; a creator test keeps it equal to the workspace catalog. */
export const NODE_VITEST_VERSION = "5.0.1";

/** `@types/node` version Node projects pin; a creator test keeps it equal to the workspace's. */
export const NODE_TYPES_VERSION = "26.6.4";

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

/** The `package.json` fields this transform reads and writes. */
interface TestManifest {
  scripts?: Record<string, string>;
  devDependencies?: Record<string, string>;
  [field: string]: unknown;
}

/**
 * Rewrites `package.json` for Vitest: every `bun test …` script becomes `vitest run …`, and
 * `@types/bun` gives way to `@types/node` and `vitest`, with devDependencies kept sorted. npm
 * projects also get `overrides.vitest`: Vitest's optional peers accept any later Vitest, and npm 10
 * (Node 22's) crashes in its peer resolution unless every `vitest` peer resolves to this version.
 * @param content - Template `package.json` text.
 * @param manager - Package manager installing the project.
 * @returns The rewritten text, or undefined when there is no `bun test` script or no `@types/bun`.
 */
export function nodeTestManifest(content: string, manager: "npm" | "pnpm"): string | undefined {
  const manifest = JSON.parse(content) as TestManifest;
  const scripts = manifest.scripts ?? {};
  const dev = manifest.devDependencies ?? {};
  if (!BUN_TEST.test(scripts["test"] ?? "") || dev["@types/bun"] === undefined) return undefined;
  manifest.scripts = Object.fromEntries(
    Object.entries(scripts).map(([name, command]) => [
      name,
      command.replace(BUN_TEST, "vitest run"),
    ]),
  );
  const { "@types/bun": _bun, ...rest } = dev;
  const next = { ...rest, "@types/node": NODE_TYPES_VERSION, vitest: NODE_VITEST_VERSION };
  manifest.devDependencies = Object.fromEntries(
    Object.entries(next).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)),
  );
  if (manager === "npm") manifest["overrides"] = { vitest: NODE_VITEST_VERSION };
  return `${JSON.stringify(manifest, null, 2)}\n`;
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
function invalid(path: string) {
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
 * Converts the staged project's tests to Vitest: `package.json`, `tsconfig.json`,
 * `vitest.config.ts` and every `tests/**\/*.test.ts` file.
 * @param root - Staged project root.
 * @param manager - Package manager installing the project.
 * @returns Completion once every file is rewritten; a template-shape failure otherwise.
 */
export const useNodeTestRunnerEffect = Effect.fn("ProjectFiles.nodeTestRunner")(function* (
  root: string,
  manager: "npm" | "pnpm",
) {
  const fs = yield* GeneratorFileSystem;
  const manifestPath = join(root, "package.json");
  const manifest = nodeTestManifest(yield* fs.readText(manifestPath), manager);
  if (manifest === undefined) return yield* invalid(manifestPath);
  yield* fs.write(manifestPath, manifest);
  yield* replaceOnceEffect(join(root, "tsconfig.json"), '"types": ["bun"]', '"types": ["node"]');
  yield* fs.write(join(root, "vitest.config.ts"), NODE_VITEST_CONFIG, { mode: 0o644 });
  const tests = (yield* listProjectFilesEffect(root)).filter(
    (path) => path.startsWith("tests/") && path.endsWith(".test.ts"),
  );
  for (const path of tests) {
    const source = nodeTestSource(yield* fs.readText(join(root, path)));
    if (source === undefined) return yield* invalid(join(root, path));
    yield* fs.write(join(root, path), source);
  }
});
