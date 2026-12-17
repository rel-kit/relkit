/**
 * Reads and writes the files of `.relkit/cache` through the CLI filesystem service. A write goes
 * to a fresh temporary directory beside its destination and is renamed into place, so a reader
 * sees the old file or the new one, never part of one. The temporary directory belongs to the
 * write's scope: success, failure and interruption all remove it.
 */
import { basename, dirname, join } from "node:path";
import { Effect, Option, Schema } from "effect";
import { cleanupEffect } from "../services/cleanup.service.js";
import type { FileSystemCapabilities } from "../services/filesystem.types.js";
import { CacheEntryDamaged, CacheEntryUnreadable } from "./cache.errors.js";
import { CACHE_FORMAT, cacheIndexJson } from "./cache.schemas.js";
import type { CacheIndex } from "./cache.types.js";
import { INDEX_FILE, STAGE_PREFIX } from "./cache-paths.js";

/**
 * Writes one file atomically.
 * @param files - Filesystem service.
 * @param request - Absolute destination and its complete text.
 * @returns Completion once the file is in place; the temporary directory is gone either way.
 */
export const writeAtomic = Effect.fn("Cache.writeAtomic")(function* (
  files: FileSystemCapabilities,
  request: { readonly path: string; readonly text: string },
) {
  const directory = dirname(request.path);
  yield* files.mkdir(directory);
  yield* Effect.scoped(
    Effect.gen(function* () {
      const stage = yield* Effect.acquireRelease(
        files.stage(join(directory, STAGE_PREFIX)),
        (stage) => cleanupEffect("cache.stage.remove", files.remove(stage)),
      );
      const staged = join(stage, basename(request.path));
      yield* files.writeText(staged, request.text);
      yield* files.rename(staged, request.path);
    }),
  );
});

/**
 * Reads one cache file as text.
 * @param files - Filesystem service.
 * @param request - Cache directory and the file's path inside it.
 * @returns The text; none when the file is absent; an unreadable file is a typed failure.
 */
export const readCacheText = Effect.fn("Cache.readText")(function* (
  files: FileSystemCapabilities,
  request: { readonly directory: string; readonly file: string },
) {
  const path = join(request.directory, request.file);
  if (!(yield* files.exists(path))) return Option.none<string>();
  const text = yield* files
    .readText(path)
    .pipe(Effect.mapError((cause) => new CacheEntryUnreadable({ file: request.file, cause })));

  return Option.some(text);
});

/**
 * Reads and parses the index.
 * @param files - Filesystem service.
 * @param directory - Absolute cache directory.
 * @returns The index, none when absent, or a failure for an unreadable or damaged index.
 */
export const readIndex = Effect.fn("Cache.readIndex")(function* (
  files: FileSystemCapabilities,
  directory: string,
) {
  const maybeText = yield* readCacheText(files, { directory, file: INDEX_FILE });
  if (Option.isNone(maybeText)) return Option.none<CacheIndex>();
  const index = yield* Schema.decodeUnknownEffect(cacheIndexJson)(maybeText.value).pipe(
    Effect.mapError(() => new CacheEntryDamaged({ file: INDEX_FILE, reason: "schema" })),
  );
  if (index.format !== CACHE_FORMAT)
    return yield* new CacheEntryDamaged({ file: INDEX_FILE, reason: "format" });

  return Option.some(index);
});

/**
 * Writes the index atomically.
 * @param files - Filesystem service.
 * @param request - Absolute cache directory and the index.
 * @returns Completion once the index is in place.
 */
export function writeIndex(
  files: FileSystemCapabilities,
  request: { readonly directory: string; readonly index: CacheIndex },
) {
  return writeAtomic(files, {
    path: join(request.directory, INDEX_FILE),
    text: `${JSON.stringify(request.index)}\n`,
  });
}
