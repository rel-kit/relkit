/**
 * The kept development generation (task 4.1 of `fast-start-and-build`) is shared by every stage
 * that links it, wherever the stage lies. Node resolves a linked module from its real path, so
 * the kept `runtime.manifest.ts` must import the project's files relative to the kept directory,
 * not to the stage of the session that wrote it. The programmatic `startDev` stages under
 * `.relkit/generated/generation-<n>`, one level above the CLI's `.relkit/generated/.dev-*`.
 */
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readdir, readFile, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";
import { startDev } from "../../src/commands/dev.js";
import { createDevLocalCompiler } from "../../src/commands/dev-local.js";

registerCommandCleanup();

/**
 * Lists the relative specifiers a manifest imports.
 * @param source - Manifest source.
 * @returns Specifiers that start with `.`.
 */
function relativeImports(source: string): string[] {
  return [...source.matchAll(/(?:from |import\()"(\.[^"]+)"/gu)].map((match) => match[1]!);
}

test("the kept manifest imports the project's files from the kept generation", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const compiler = createDevLocalCompiler(root);
  const session = await startDev({
    projectRoot: root,
    compile: compiler.compile,
    stablePort: 0,
    installSignalHandlers: false,
    logger: { human: false, json: false },
  }).catch(async (cause: unknown) => {
    await compiler.close();
    throw cause;
  });
  try {
    const base = join(root, ".relkit", "cache", "generation");
    const [key] = await readdir(base);
    const server = await realpath(join(base, key!, "server"));
    const source = await readFile(join(server, "runtime.manifest.ts"), "utf8");
    const imports = relativeImports(source).filter((specifier) => specifier.startsWith("../"));
    expect(imports.length).toBeGreaterThan(0);
    expect(imports.filter((specifier) => !existsSync(resolve(server, specifier)))).toEqual([]);
  } finally {
    await session.stop();
    await compiler.close();
  }
}, 120_000);
