/** Actual Node child ownership: exit, pending readiness cancellation and private environment isolation. */
import { expect, test } from "bun:test";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { delimiter, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { Effect, Fiber, Schedule } from "effect";
import { acquireInspectorUi } from "../src/ui-native.service.js";

/** Gives the native adapter one exact executable fixture and an unused loopback UI port. */
async function fixture(source: string) {
  const root = await mkdtemp(join(tmpdir(), "relkit-ui-owner-"));
  const entry = join(root, "server.mjs");
  const marker = join(root, "receipt.json");
  await writeFile(
    entry,
    `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(marker)}, JSON.stringify({ pid: process.pid, secret: process.env.RELKIT_INSPECTOR_SESSION_TOKEN }));\n${source}`,
  );
  const probe = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const port = probe.port!;
  await probe.stop(true);
  return {
    entry,
    marker,
    options: { hostname: "127.0.0.1", port },
    close: () => rm(root, { recursive: true, force: true }),
  };
}

/** Reads only the owned child receipt while startup remains in progress. */
function receipt(path: string) {
  return Effect.tryPromise({
    try: async () => JSON.parse(await readFile(path, "utf8")) as { pid: number; secret?: string },
    catch: (cause) => cause,
  }).pipe(Effect.retry(Schedule.spaced(10)), Effect.timeout(2000));
}

test("a native UI exit fails acquisition immediately with its actual exit code", async () => {
  const f = await fixture("process.exit(17);");
  try {
    await expect(
      Effect.runPromise(
        Effect.scoped(acquireInspectorUi(f.entry, f.options, "http://127.0.0.1:1", "private")),
      ),
    ).rejects.toMatchObject({
      operation: "ui.exited",
      cause: { message: expect.stringMatching(/^The interface stopped .+, with exit code 17\.$/u) },
    });
  } finally {
    await f.close();
  }
});

test("interrupting pending readiness joins the exact child before fixture release", async () => {
  const f = await fixture("setInterval(() => {}, 1000);");
  try {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const fiber = yield* Effect.forkChild(
            Effect.scoped(acquireInspectorUi(f.entry, f.options, "http://127.0.0.1:1", "private")),
          );
          const child = yield* receipt(f.marker);
          expect(() => process.kill(child.pid, 0)).not.toThrow();
          yield* Fiber.interrupt(fiber);
          expect(() => process.kill(child.pid, 0)).toThrow();
        }),
      ),
    );
  } finally {
    await f.close();
  }
});

test("the UI child does not inherit an application's bridge token", async () => {
  const f = await fixture("setInterval(() => {}, 1000);");
  const previous = process.env.RELKIT_INSPECTOR_SESSION_TOKEN;
  process.env.RELKIT_INSPECTOR_SESSION_TOKEN = "must-stay-server-only";
  try {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const fiber = yield* Effect.forkChild(
            Effect.scoped(acquireInspectorUi(f.entry, f.options, "http://127.0.0.1:1", "private")),
          );
          expect((yield* receipt(f.marker)).secret).toBeUndefined();
          yield* Fiber.interrupt(fiber);
        }),
      ),
    );
  } finally {
    if (previous === undefined) delete process.env.RELKIT_INSPECTOR_SESSION_TOKEN;
    else process.env.RELKIT_INSPECTOR_SESSION_TOKEN = previous;
    await f.close();
  }
});

test("with `node` aliased to Bun first on PATH the UI child still runs on a real Node", async () => {
  const f = await fixture(
    `writeFileSync(${JSON.stringify(`${process.pid}.runtime`)}, JSON.stringify({ bun: process.versions.bun ?? null, path: process.env.PATH }));\nsetInterval(() => {}, 1000);`,
  );
  const alias = await mkdtemp(join(tmpdir(), "bun-node-alias-"));
  await symlink(process.execPath, join(alias, "node"));
  const previous = process.env.PATH;
  process.env.PATH = `${alias}${delimiter}${previous}`;
  try {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const fiber = yield* Effect.forkChild(
            Effect.scoped(acquireInspectorUi(f.entry, f.options, "http://127.0.0.1:1", "private")),
          );
          yield* receipt(f.marker);
          const started = yield* runtimeReceipt(join(dirname(f.entry), `${process.pid}.runtime`));
          expect(started.bun).toBeNull();
          expect(started.path.split(delimiter)).not.toContain(alias);
          yield* Fiber.interrupt(fiber);
        }),
      ),
    );
  } finally {
    process.env.PATH = previous;
    await rm(alias, { recursive: true, force: true });
    await f.close();
  }
});

/** Reads the runtime the child reported about itself. */
function runtimeReceipt(path: string) {
  return Effect.tryPromise({
    try: async () =>
      JSON.parse(await readFile(path, "utf8")) as { bun: string | null; path: string },
    catch: (cause) => cause,
  }).pipe(Effect.retry(Schedule.spaced(10)), Effect.timeout(5000));
}

test("an occupied UI port fails before spawning instead of trusting the other server", async () => {
  const f = await fixture("setInterval(() => {}, 1000);");
  const occupant = Bun.serve({ ...f.options, fetch: () => new Response("stale inspector") });
  try {
    await expect(
      Effect.runPromise(
        Effect.scoped(acquireInspectorUi(f.entry, f.options, "http://127.0.0.1:1", "private")),
      ),
    ).rejects.toMatchObject({
      operation: "ui.port-in-use",
      cause: { message: `Port ${f.options.port} on 127.0.0.1 is already in use.` },
    });
    expect(await Bun.file(f.marker).exists()).toBe(false);
  } finally {
    await occupant.stop(true);
    await f.close();
  }
});
