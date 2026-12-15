/**
 * A kept development generation stays while any session runs it, wherever that session stages
 * (task 4.1 of `fast-start-and-build`). The programmatic `startDev` stages under its configured
 * generated directory, outside the CLI's `.relkit/generated/.dev-*`; neither pruning nor
 * `relkit cache clear` may delete the generation its server runs from.
 */
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, readdir, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";
import { pruneKept } from "../../src/commands/build-stage-reuse.js";
import { startDev } from "../../src/commands/dev.js";
import { createDevLocalCompiler } from "../../src/commands/dev-local.js";
import { runCli } from "../../src/main.js";
import { fileSystemLayer } from "../../src/services/filesystem.service.js";

registerCommandCleanup();

test("pruning and cache clear keep the generation a custom-directory session runs", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const compiler = createDevLocalCompiler(root);
  const session = await startDev({
    projectRoot: root,
    compile: compiler.compile,
    stablePort: 0,
    generatedDirectory: "custom-generated",
    installSignalHandlers: false,
    logger: { human: false, json: false },
  }).catch(async (cause: unknown) => {
    await compiler.close();
    throw cause;
  });
  try {
    const base = join(root, ".relkit", "cache", "generation");
    const [live] = await readdir(base);
    const old = new Date(Date.UTC(2026, 0, 1));
    await utimes(join(base, live!, "files.json"), old, old);
    // Newer generations, enough to push the running one out of the newest few.
    for (const [minute, name] of ["newer", "newest", "current"].entries()) {
      await mkdir(join(base, name), { recursive: true });
      await writeFile(join(base, name, "files.json"), "{}\n");
      const at = new Date(Date.UTC(2026, 0, 2, 0, minute));
      await utimes(join(base, name, "files.json"), at, at);
    }

    await Effect.runPromise(
      pruneKept({ projectRoot: root, current: join(base, "current") }).pipe(
        Effect.provide(fileSystemLayer),
      ),
    );
    expect(existsSync(join(base, live!, "server"))).toBe(true);

    const cleared = await runCli(["cache", "clear", "--project-root", root], {
      io: { stdout: () => undefined, stderr: () => undefined },
      installSignalHandlers: false,
    });
    expect(cleared).toBe(0);
    expect(await readdir(base)).toEqual([live!]);
    expect(existsSync(join(root, ".relkit", "cache", "index.json"))).toBe(false);
  } finally {
    await session.stop();
    await compiler.close();
  }
}, 120_000);
