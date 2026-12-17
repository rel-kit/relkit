/**
 * `relkit dev` starts the environment helper beside the cache lookup (task 4.4 of
 * `fast-start-and-build`): a resolution after `prefetch` joins the helper that is already running,
 * so a helper that takes a fixed time does not add that time after the work it overlapped, and the
 * values are the helper's, read once.
 */
import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Layer } from "effect";
import { CliDevEnvironment } from "../../src/services/dev-environment.service.js";
import { fileSystemLayer } from "../../src/services/filesystem.service.js";
import { CliProcess } from "../../src/services/process.service.js";

const HELPER_MS = 400;

test("a prefetched environment costs nothing after the work it ran beside", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-env-prefetch-"));
  try {
    await writeFile(join(root, ".env"), "VALUE=from-file\n");
    let runs = 0;
    const helper = Layer.succeed(
      CliProcess,
      CliProcess.of({
        run: () =>
          Effect.sleep(HELPER_MS).pipe(
            Effect.tap(() => Effect.sync(() => (runs += 1))),
            Effect.as({
              exitCode: 0,
              stdout: JSON.stringify({ VALUE: "from-helper" }),
              stderr: "",
            }),
          ),
      }),
    );
    const layer = Layer.effect(CliDevEnvironment, CliDevEnvironment.make({})).pipe(
      Layer.provide(Layer.merge(fileSystemLayer, helper)),
    );
    const waited = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const service = yield* CliDevEnvironment;
          yield* service.prefetch(root);
          // The cache lookup and the rest of the initial check run meanwhile.
          yield* Effect.sleep(HELPER_MS);
          const started = Date.now();
          const environment = yield* service.resolve(root);
          expect(environment.VALUE).toBe("from-helper");
          return Date.now() - started;
        }),
      ).pipe(Effect.provide(layer)),
    );
    expect(waited).toBeLessThan(HELPER_MS / 2);
    expect(runs).toBe(1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a dotenv change after the prefetch makes the next resolution read the files again", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-env-prefetch-"));
  try {
    await writeFile(join(root, ".env"), "VALUE=first\n");
    let runs = 0;
    const helper = Layer.succeed(
      CliProcess,
      CliProcess.of({
        run: () =>
          Effect.sync(() => {
            runs += 1;
            return {
              exitCode: 0,
              stdout: JSON.stringify({ VALUE: runs === 1 ? "prefetched" : "reread" }),
              stderr: "",
            };
          }),
      }),
    );
    const layer = Layer.effect(CliDevEnvironment, CliDevEnvironment.make({})).pipe(
      Layer.provide(Layer.merge(fileSystemLayer, helper)),
    );
    const environment = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const service = yield* CliDevEnvironment;
          yield* service.prefetch(root);
          yield* Effect.sleep(50);
          // The initial check failed; the developer edits `.env` before the first start.
          yield* Effect.promise(() => writeFile(join(root, ".env"), "VALUE=second value\n"));
          return yield* service.resolve(root);
        }),
      ).pipe(Effect.provide(layer)),
    );
    expect(environment.VALUE).toBe("reread");
    expect(runs).toBe(2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
