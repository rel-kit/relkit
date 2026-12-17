/**
 * One contract for both layers of the cache: the live layer over the CLI filesystem service and
 * the test layer over an in-memory filesystem. Stored entries read back; a truncated payload, a
 * payload that does not match its hash and an index of an unknown format are damaged, and
 * removing the entry drops them; a new store keeps the other mode's entry and removes payloads
 * no entry names; a missing cache reads as empty and clears without failing. The live layer
 * also removes a temporary directory a killed writer left once it is an hour old.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Option } from "effect";
import { TestClock } from "effect/testing";
import { CliCache } from "../../src/cache/cache.service.js";
import { CliFileSystem, fileSystemLayer } from "../../src/services/filesystem.service.js";
import { cacheTestLayer } from "./memory-filesystem.js";
import { sampleCheck, sampleEntry } from "./cache-fixtures.js";

/** The live cache, with the filesystem it writes through exposed to the test. */
const liveLayer = Layer.effect(CliCache, CliCache.make).pipe(Layer.provideMerge(fileSystemLayer));

const layers = [
  {
    name: "live",
    layer: () => liveLayer,
    root: () => mkdtempSync(join(tmpdir(), "relkit-cache-contract-")),
  },
  { name: "in memory", layer: () => cacheTestLayer(), root: () => "/project" },
] as const;

for (const variant of layers) {
  describe(`the ${variant.name} cache`, () => {
    /** Runs one case against a fresh layer and project root, removing a live root after. */
    const contract = (
      name: string,
      body: (root: string) => Effect.Effect<void, unknown, CliCache | CliFileSystem>,
    ) =>
      it.effect(name, () => {
        const root = variant.root();
        return body(root).pipe(
          Effect.provide(variant.layer()),
          Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true }))),
        );
      });

    const slot = (projectRoot: string) => ({ projectRoot, mode: "development" as const });

    contract("reads back what it stored", (root) =>
      Effect.gen(function* () {
        const cache = yield* CliCache;
        yield* cache.store({ ...slot(root), entry: sampleEntry(), check: sampleCheck(root) });
        const entry = yield* cache.entry(slot(root));
        expect(Option.isSome(entry)).toBe(true);
        const check = yield* cache.payload({ projectRoot: root, entry: Option.getOrThrow(entry) });
        expect(check).toEqual(sampleCheck(root));
      }),
    );

    contract("treats a truncated payload as damaged, and removal drops the entry", (root) =>
      Effect.gen(function* () {
        const cache = yield* CliCache;
        const files = yield* CliFileSystem;
        yield* cache.store({ ...slot(root), entry: sampleEntry(), check: sampleCheck(root) });
        const entry = Option.getOrThrow(yield* cache.entry(slot(root)));
        const path = join(root, ".relkit/cache/results", `${entry.payload}.json`);
        const text = yield* files.readText(path);
        yield* files.writeText(path, text.slice(0, text.length / 2));
        const read = yield* cache.payload({ projectRoot: root, entry }).pipe(Effect.flip);
        expect(read._tag).toBe("CacheEntryDamaged");
        yield* cache.remove(slot(root));
        expect(Option.isNone(yield* cache.entry(slot(root)))).toBe(true);
        expect(yield* files.exists(path)).toBe(false);
      }),
    );

    contract("treats a payload that does not match its hash as damaged", (root) =>
      Effect.gen(function* () {
        const cache = yield* CliCache;
        const files = yield* CliFileSystem;
        yield* cache.store({ ...slot(root), entry: sampleEntry(), check: sampleCheck(root) });
        const entry = Option.getOrThrow(yield* cache.entry(slot(root)));
        const path = join(root, ".relkit/cache/results", `${entry.payload}.json`);
        yield* files.writeText(path, `${JSON.stringify(sampleCheck(root, "two"))}\n`);
        const read = yield* cache.payload({ projectRoot: root, entry }).pipe(Effect.flip);
        expect(read).toMatchObject({ _tag: "CacheEntryDamaged", reason: "hash" });
      }),
    );

    contract("treats an index of an unknown format as damaged, and removal deletes it", (root) =>
      Effect.gen(function* () {
        const cache = yield* CliCache;
        const files = yield* CliFileSystem;
        yield* cache.store({ ...slot(root), entry: sampleEntry(), check: sampleCheck(root) });
        const index = join(root, ".relkit/cache/index.json");
        const text = yield* files.readText(index);
        yield* files.writeText(index, text.replace('"format":1', '"format":99'));
        const read = yield* cache.entry(slot(root)).pipe(Effect.flip);
        expect(read).toMatchObject({ _tag: "CacheEntryDamaged", reason: "format" });
        yield* cache.remove(slot(root));
        expect(yield* files.exists(index)).toBe(false);
      }),
    );

    contract("keeps the other mode and removes payloads no entry names", (root) =>
      Effect.gen(function* () {
        const cache = yield* CliCache;
        const files = yield* CliFileSystem;
        yield* cache.store({ ...slot(root), entry: sampleEntry(), check: sampleCheck(root) });
        const production = { projectRoot: root, mode: "production" as const };
        yield* cache.store({ ...production, entry: sampleEntry(), check: sampleCheck(root, "p") });
        yield* cache.store({
          ...slot(root),
          entry: sampleEntry(),
          check: sampleCheck(root, "two"),
        });
        const development = Option.getOrThrow(yield* cache.entry(slot(root)));
        const kept = Option.getOrThrow(yield* cache.entry(production));
        const stored = yield* files.files(join(root, ".relkit/cache"), ["results/*.json"]);
        expect([...stored].sort()).toEqual(
          [`results/${development.payload}.json`, `results/${kept.payload}.json`].sort(),
        );
        const temporary = yield* files.files(join(root, ".relkit/cache"), ["**/staging-*/**"]);
        expect(temporary).toEqual([]);
      }),
    );

    if (variant.name === "live")
      contract("removes a temporary directory a killed writer left, once it is stale", (root) =>
        Effect.gen(function* () {
          const cache = yield* CliCache;
          const stale = join(root, ".relkit/cache/results/staging-killed");
          const fresh = join(root, ".relkit/cache/staging-running");
          for (const stage of [stale, fresh]) {
            mkdirSync(stage, { recursive: true });
            writeFileSync(join(stage, "part.json"), "{");
          }
          const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
          utimesSync(stale, old, old);
          // The test clock starts at zero; the directories' times are real.
          yield* TestClock.setTime(Date.now());
          yield* cache.store({ ...slot(root), entry: sampleEntry(), check: sampleCheck(root) });
          expect(existsSync(stale)).toBe(false);
          expect(existsSync(fresh)).toBe(true);
        }),
      );

    contract("reads a missing cache as empty and clears it without one", (root) =>
      Effect.gen(function* () {
        const cache = yield* CliCache;
        const files = yield* CliFileSystem;
        expect(Option.isNone(yield* cache.entry(slot(root)))).toBe(true);
        yield* cache.clear(root);
        yield* cache.store({ ...slot(root), entry: sampleEntry(), check: sampleCheck(root) });
        yield* cache.clear(root);
        expect(yield* files.exists(join(root, ".relkit/cache"))).toBe(false);
      }),
    );
  });
}
