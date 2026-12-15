/**
 * The project cache: check results kept in `.relkit/cache` between CLI runs (design D2, D7).
 * The service stores and verifies; it does not decide whether a result fits the current
 * sources, which is the check's lookup (`check-cache.ts`). Every file goes through the CLI
 * filesystem service, written to a temporary directory and renamed into place, payload first
 * and index last, so another process sees a complete index or the previous one. A payload is
 * named by the hash of its bytes and verified against it when read.
 */
import { dirname, join } from "node:path";
import { Array, Clock, Context, Effect, Layer, Option, Record, Schema } from "effect";
import { observeCli } from "../cli-runtime.js";
import { entries, liveKeptGenerations } from "../commands/build-stage-live.js";
import { CliCleanup } from "../services/cleanup.service.js";
import { CliFileSystem, fileSystemLayer } from "../services/filesystem.service.js";
import { CacheEntryDamaged } from "./cache.errors.js";
import { CACHE_FORMAT, cachedCheckJson } from "./cache.schemas.js";
import type {
  CacheCapabilities,
  CacheEntry,
  CacheIndex,
  CacheRecordRequest,
  CacheSlot,
  CacheStoreRequest,
} from "./cache.types.js";
import { readCacheText, readIndex, writeAtomic, writeIndex } from "./cache-files.js";
import { sha256 } from "./cache-hash.js";
import {
  cacheDirectory,
  INDEX_FILE,
  payloadFile,
  RESULTS_DIRECTORY,
  STAGE_PREFIX,
} from "./cache-paths.js";

/** Age after which a temporary directory belongs to no running write: one hour. */
const STALE_STAGE_MS = 60 * 60 * 1000;

/** Check results kept between runs, substitutable by a Layer over an in-memory filesystem. */
export class CliCache extends Context.Service<CliCache, CacheCapabilities>()("relkit/cli/Cache", {
  make: Effect.gen(function* () {
    const files = yield* CliFileSystem;
    const cleanup = yield* CliCleanup;

    const entry = Effect.fn("CliCache.entry")(function* (slot: CacheSlot) {
      const index = yield* readIndex(files, cacheDirectory(slot.projectRoot));

      return Option.flatMap(index, (found) => Record.get(found.entries, slot.mode));
    });

    const payload = Effect.fn("CliCache.payload")(function* (request: {
      readonly projectRoot: string;
      readonly entry: CacheEntry;
    }) {
      const file = payloadFile(request.entry.payload);
      const maybeText = yield* readCacheText(files, {
        directory: cacheDirectory(request.projectRoot),
        file,
      });
      if (Option.isNone(maybeText))
        return yield* new CacheEntryDamaged({ file, reason: "missing" });
      const text = maybeText.value;
      if (sha256(text) !== request.entry.payload)
        return yield* new CacheEntryDamaged({ file, reason: "hash" });
      return yield* Schema.decodeUnknownEffect(cachedCheckJson)(text).pipe(
        Effect.mapError(() => new CacheEntryDamaged({ file, reason: "schema" })),
      );
    });

    /** The index to extend: the current one, or an empty one when it is absent or unusable. */
    const currentIndex = (directory: string) =>
      readIndex(files, directory).pipe(
        Effect.map(Option.getOrElse((): CacheIndex => ({ format: CACHE_FORMAT, entries: {} }))),
        Effect.orElseSucceed((): CacheIndex => ({ format: CACHE_FORMAT, entries: {} })),
      );

    /** Removes every payload the index does not name; payloads are few, one per mode. */
    const prune = Effect.fn("CliCache.prune")(function* (directory: string, index: CacheIndex) {
      const named = new Set(
        Record.values(index.entries).map((stored) => payloadFile(stored.payload)),
      );
      const stored = yield* files.files(directory, [`${RESULTS_DIRECTORY}/*.json`]);
      const stale = stored.filter((file) => !named.has(file));
      yield* Effect.forEach(stale, (file) => files.remove(join(directory, file)), {
        concurrency: 4,
        discard: true,
      });
      yield* pruneStages(directory);
    });

    /**
     * Removes temporary directories a killed writer left, once they are older than any write
     * still in progress could be. An empty one is not listed and stays; it holds no bytes.
     */
    const pruneStages = Effect.fn("CliCache.pruneStages")(function* (directory: string) {
      const staged = yield* files.files(directory, [
        `${STAGE_PREFIX}*/*`,
        `${RESULTS_DIRECTORY}/${STAGE_PREFIX}*/*`,
      ]);
      if (Array.isReadonlyArrayEmpty(staged)) return;
      const now = yield* Clock.currentTimeMillis;
      const stages = Array.dedupe(staged.map((file) => join(directory, dirname(file))));
      yield* Effect.forEach(
        stages,
        (stage) =>
          files
            .stat(stage)
            .pipe(
              Effect.flatMap((stats) =>
                now - stats.mtimeMs > STALE_STAGE_MS ? files.remove(stage) : Effect.void,
              ),
            ),
        { concurrency: 4, discard: true },
      );
    });

    const store = Effect.fn("CliCache.store")(function* (request: CacheStoreRequest) {
      const directory = cacheDirectory(request.projectRoot);
      const text = `${JSON.stringify(request.check)}\n`;
      const hash = sha256(text);
      yield* writeAtomic(files, { path: join(directory, payloadFile(hash)), text });
      // Read as late as possible: another process's entry for another mode is kept.
      const previous = yield* currentIndex(directory);
      const index: CacheIndex = {
        format: CACHE_FORMAT,
        entries: { ...previous.entries, [request.mode]: { ...request.entry, payload: hash } },
      };
      yield* writeIndex(files, { directory, index });
      yield* prune(directory, index);
    });

    const remove = Effect.fn("CliCache.remove")(function* (slot: CacheSlot) {
      const directory = cacheDirectory(slot.projectRoot);
      const maybeIndex = yield* readIndex(files, directory).pipe(
        Effect.catchTag("CacheEntryUnreadable", () => Effect.succeed(Option.none<CacheIndex>())),
        Effect.catchTag("CacheEntryDamaged", () =>
          files.remove(join(directory, INDEX_FILE)).pipe(Effect.as(Option.none<CacheIndex>())),
        ),
      );
      if (Option.isNone(maybeIndex) || !Record.has(maybeIndex.value.entries, slot.mode)) return;
      const index = maybeIndex.value;
      const next = { ...index, entries: Record.remove(index.entries, slot.mode) };
      yield* writeIndex(files, { directory, index: next });
      yield* prune(directory, next);
    });

    const readRecord = Effect.fn("CliCache.readRecord")((request: CacheRecordRequest) =>
      readCacheText(files, { directory: cacheDirectory(request.projectRoot), file: request.file }),
    );

    const writeRecord = Effect.fn("CliCache.writeRecord")(
      (request: CacheRecordRequest & { readonly text: string }) =>
        writeAtomic(files, {
          path: join(cacheDirectory(request.projectRoot), request.file),
          text: request.text,
        }),
    );

    const removeRecord = Effect.fn("CliCache.removeRecord")((request: CacheRecordRequest) =>
      files.remove(join(cacheDirectory(request.projectRoot), request.file)),
    );

    /** Removes the cache but the kept generations a running development session links. */
    const clear = Effect.fn("CliCache.clear")(function* (projectRoot: string) {
      const directory = cacheDirectory(projectRoot);
      const live = yield* liveKeptGenerations(projectRoot);
      if (live.size === 0) return yield* files.remove(directory);

      const generations = join(directory, "generation");
      const doomed = yield* Effect.sync(() => [
        ...entries(directory)
          .filter((name) => name !== "generation")
          .map((name) => join(directory, name)),
        ...entries(generations)
          .map((name) => join(generations, name))
          .filter((path) => !live.has(path)),
      ]);

      yield* Effect.forEach(doomed, (path) => files.remove(path), { discard: true });
    });

    const service: CacheCapabilities = {
      entry: (slot) => observeCli("cache.entry", entry(slot)),
      payload: (request) => observeCli("cache.payload", payload(request)),
      store: (request) =>
        observeCli("cache.store", store(request).pipe(Effect.provideService(CliCleanup, cleanup))),
      remove: (slot) =>
        observeCli("cache.remove", remove(slot).pipe(Effect.provideService(CliCleanup, cleanup))),
      readRecord: (request) => observeCli("cache.readRecord", readRecord(request)),
      writeRecord: (request) =>
        observeCli(
          "cache.writeRecord",
          writeRecord(request).pipe(Effect.provideService(CliCleanup, cleanup)),
        ),
      removeRecord: (request) => observeCli("cache.removeRecord", removeRecord(request)),
      clear: (projectRoot) => observeCli("cache.clear", clear(projectRoot)),
    };
    return service;
  }),
}) {}

/** The cache over the live filesystem service. */
export const cacheLayer = Layer.effect(CliCache, CliCache.make).pipe(
  Layer.provide(fileSystemLayer),
);
