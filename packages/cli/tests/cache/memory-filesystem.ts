/**
 * An in-memory CLI filesystem for the cache's test layer. It keeps file texts and directories
 * in maps, implements what the cache uses (read, write, directories, stage, rename, remove,
 * listing) with the live layer's observable behavior, and dies on anything else, so a cache
 * change that starts using another capability fails its tests instead of passing silently.
 */
import { dirname } from "node:path";
import { Effect, Layer } from "effect";
import { cliAdapterError } from "../../src/cli-errors.js";
import { globMatch } from "../../src/runtime/glob.js";
import { cleanupLayer } from "../../src/services/cleanup.service.js";
import { CliFileSystem } from "../../src/services/filesystem.service.js";
import { CliCache } from "../../src/cache/cache.service.js";

/** The state of one in-memory filesystem: absolute paths to texts, and directories. */
export interface MemoryFiles {
  readonly files: Map<string, string>;
  readonly directories: Set<string>;
}

/**
 * Builds the filesystem service over fresh in-memory state.
 * @param state - Shared maps a test can inspect.
 * @returns The service implementation.
 */
export function memoryFileSystem(state: MemoryFiles) {
  let staged = 0;
  const missing = (operation: string, path: string) =>
    cliAdapterError(operation, Object.assign(new Error(`ENOENT: ${path}`), { code: "ENOENT" }));
  const unsupported = (name: string) => () =>
    Effect.die(new Error(`The memory filesystem does not support ${name}.`));
  const under = (root: string) => (path: string) => path === root || path.startsWith(`${root}/`);
  return CliFileSystem.of({
    readText: (path) => {
      const text = state.files.get(path);
      return text === undefined
        ? Effect.fail(missing("filesystem.readText", path))
        : Effect.succeed(text);
    },
    writeText: (path, text) =>
      Effect.sync(() => {
        state.files.set(path, text);
      }),
    mkdir: (path) =>
      Effect.sync(() => {
        for (let directory = path; directory !== dirname(directory); directory = dirname(directory))
          state.directories.add(directory);
      }),
    remove: (path) =>
      Effect.sync(() => {
        for (const file of [...state.files.keys()].filter(under(path))) state.files.delete(file);
        for (const directory of [...state.directories].filter(under(path)))
          state.directories.delete(directory);
      }),
    rename: (source, target) => {
      const text = state.files.get(source);
      if (text === undefined) return Effect.fail(missing("filesystem.rename", source));
      return Effect.sync(() => {
        state.files.delete(source);
        state.files.set(target, text);
      });
    },
    stage: (prefix) =>
      Effect.sync(() => {
        staged += 1;
        const directory = `${prefix}${staged.toString().padStart(6, "0")}`;
        state.directories.add(directory);
        return directory;
      }),
    exists: (path) => Effect.sync(() => state.files.has(path) || state.directories.has(path)),
    files: (root, patterns) =>
      Effect.sync(() =>
        [...state.files.keys()]
          .filter((path) => path.startsWith(`${root}/`))
          .map((path) => path.slice(root.length + 1))
          .filter((path) => patterns.some((pattern) => globMatch(path, pattern)))
          .sort(),
      ),
    writeExclusive: unsupported("writeExclusive"),
    chmod: unsupported("chmod"),
    copy: unsupported("copy"),
    symlink: unsupported("symlink"),
    unlink: unsupported("unlink"),
    stat: unsupported("stat"),
  });
}

/**
 * The cache's test layer: the live cache over an in-memory filesystem, both exposed.
 * @param state - Maps the filesystem keeps its files in.
 * @returns A layer providing CliCache and the CliFileSystem it uses.
 */
export function cacheTestLayer(state: MemoryFiles = { files: new Map(), directories: new Set() }) {
  const files = Layer.succeed(CliFileSystem, memoryFileSystem(state));
  return Layer.effect(CliCache, CliCache.make).pipe(
    Layer.provideMerge(Layer.merge(files, cleanupLayer)),
  );
}
