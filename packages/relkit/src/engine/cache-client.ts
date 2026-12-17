import { createCacheClient } from "../cache/index.js";
import type { DependencyClientBuildOptions } from "./dependencies.js";
import { isImportedCopy } from "../invocation/imported-copies.js";
import { importCacheSource } from "./cache-import-scope.js";
import { CACHE_OPERATIONS } from "./cache-operations.js";
import { DependencyNotConfiguredError } from "./dependency-errors.js";

/** Build a declared cache client that observes reads/writes through the invocation bridge.
 * @returns A guarded cache client whose methods retain the active invocation bridge.
 * @param name - Declared operation, dependency or field name.
 * @param cacheId - Canonical cache identifier bound to its schema and storage source.
 * @param source - Explicit native source or source collection.
 * @param options - Explicit configuration and dependencies for this operation.
 */
export function createCacheDependencyClient(
  name: string,
  cacheId: string,
  source: unknown,
  options: DependencyClientBuildOptions,
): unknown {
  const declaration = options.dependencies?.cache?.[name];
  // Without a source the cache has no provider: each operation fails as not configured.
  if (source === undefined) {
    const missing = () => Promise.reject(new DependencyNotConfiguredError("cache", name));
    return Object.freeze(
      Object.fromEntries(CACHE_OPERATIONS.map((operation) => [operation, missing])),
    );
  }
  return createCacheClient({
    ownerId: options.ownerId,
    cacheId,
    // An import's cache keeps its keys apart from another import of the same export (Labs).
    source: isImportedCopy(declaration) ? importCacheSource(source, cacheId) : source,
    ...(declaration?.key === undefined ? {} : { keySchema: declaration.key }),
    ...(declaration?.value === undefined ? {} : { valueSchema: declaration.value }),
    ...(declaration?.defaultTtlMs === undefined ? {} : { defaultTtlMs: declaration.defaultTtlMs }),
    ...(declaration?.maxTtlMs === undefined ? {} : { maxTtlMs: declaration.maxTtlMs }),
    ...(options.bridge === undefined ? {} : { bridge: options.bridge }),
    ...(options.signal === undefined ? {} : { signal: options.signal }),
    ...(options.deadline === undefined ? {} : { deadline: options.deadline }),
    ...(options.onObservedEdge === undefined ? {} : { onObservedEdge: options.onObservedEdge }),
    ...(options.onOperation === undefined ? {} : { onOperation: options.onOperation }),
  });
}
