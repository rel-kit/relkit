/**
 * A write interrupted between staging and renaming leaves the previous index and no temporary
 * file: the store blocks inside its rename of the new index, the test interrupts it there, and
 * the cache still reads the earlier entry, with no `staging-` path left in the filesystem.
 */
import { describe, expect, it } from "@effect/vitest";
import { Deferred, Effect, Fiber, Layer, Option } from "effect";
import { CliCache } from "../../src/cache/cache.service.js";
import { cleanupLayer } from "../../src/services/cleanup.service.js";
import { CliFileSystem } from "../../src/services/filesystem.service.js";
import { memoryFileSystem, type MemoryFiles } from "./memory-filesystem.js";
import { sampleCheck, sampleEntry } from "./cache-fixtures.js";

const root = "/project";
const slot = { projectRoot: root, mode: "development" as const };

describe("an interrupted cache write", () => {
  it.effect("keeps the previous index and leaves no temporary file", () =>
    Effect.gen(function* () {
      const state: MemoryFiles = { files: new Map(), directories: new Set() };
      const base = memoryFileSystem(state);
      const renaming = yield* Deferred.make<void>();
      let block = false;
      const files = CliFileSystem.of({
        ...base,
        rename: (source, target) =>
          block && target.endsWith("index.json")
            ? Deferred.succeed(renaming, undefined).pipe(Effect.andThen(Effect.never))
            : base.rename(source, target),
      });
      const layer = Layer.effect(CliCache, CliCache.make).pipe(
        Layer.provide(Layer.merge(Layer.succeed(CliFileSystem, files), cleanupLayer)),
      );
      yield* Effect.gen(function* () {
        const cache = yield* CliCache;
        yield* cache.store({ ...slot, entry: sampleEntry("first"), check: sampleCheck(root) });
        block = true;
        const writing = yield* Effect.forkChild(
          cache.store({ ...slot, entry: sampleEntry("second"), check: sampleCheck(root, "two") }),
        );
        yield* Deferred.await(renaming);
        yield* Fiber.interrupt(writing);
        const entry = Option.getOrThrow(yield* cache.entry(slot));
        expect(entry.identity).toBe("first");
        const paths = [...state.files.keys(), ...state.directories];
        expect(paths.filter((path) => path.includes("staging-"))).toEqual([]);
      }).pipe(Effect.provide(layer));
    }),
  );
});
