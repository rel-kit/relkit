/**
 * A candidate whose start was cancelled before its process was taken (task 4.7 of
 * `fast-start-and-build`): the process `relkit dev` started early is stopped, as a spawned one is.
 */
import { expect, test } from "bun:test";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import {
  CandidatePlatform,
  CandidatePlatformLive,
} from "../../src/supervisor/candidate-platform.js";
import { startServerPrewarm, verifyServerPrewarm } from "../../src/supervisor/candidate-prewarm.js";
import type { CandidateOptions } from "../../src/supervisor/candidate.types.js";

test("an aborted candidate stops the early server process it takes", async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "relkit-prewarm-abort-")));
  try {
    await mkdir(join(root, ".relkit", "cache"), { recursive: true });
    await mkdir(join(root, ".relkit", "generated"), { recursive: true });
    await writeFile(join(root, ".relkit", "cache", "server-prewarm.ts"), "export {};\n");
    await writeFile(join(root, ".relkit", "generated", "runtime.manifest.ts"), "export {};\n");
    const entry = join(root, "entry.ts");
    await writeFile(entry, "setInterval(() => undefined, 1_000);\n");
    startServerPrewarm(root);
    await verifyServerPrewarm(root);

    const controller = new AbortController();
    controller.abort();
    const options = { projectRoot: root, signal: controller.signal } as unknown as CandidateOptions;
    const child = await Effect.runPromise(
      CandidatePlatform.use((platform) =>
        Effect.sync(() => platform.spawn(entry, options, {})),
      ).pipe(Effect.provide(CandidatePlatformLive)),
    );
    const exited = await Promise.race([
      child.exited.then(() => true),
      Bun.sleep(3_000).then(() => false),
    ]);
    if (!exited) child.kill("SIGKILL");
    expect(exited).toBe(true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a cancelled start stops waiting for the early server process at once", async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "relkit-prewarm-wait-")));
  try {
    await mkdir(join(root, ".relkit", "cache"), { recursive: true });
    await mkdir(join(root, ".relkit", "generated"), { recursive: true });
    await writeFile(join(root, ".relkit", "cache", "server-prewarm.ts"), "export {};\n");
    // An application module whose import never finishes keeps the process from reporting.
    await writeFile(
      join(root, "stuck.ts"),
      "await new Promise(() => undefined);\nexport const stuck = true;\n",
    );
    await writeFile(
      join(root, ".relkit", "generated", "runtime.manifest.ts"),
      'import { stuck } from "../../stuck.ts";\nexport const manifest = { stuck };\n',
    );
    startServerPrewarm(root);
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 100);
    const started = Date.now();
    await verifyServerPrewarm(root, controller.signal);
    expect(Date.now() - started).toBeLessThan(1_000);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
