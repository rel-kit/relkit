/**
 * The keys of an imported service's cache (design D8, Labs). A cache provider serves every cache of
 * one entry and namespaces keys by the entry, so two imports of one export would share the keys of
 * their caches. The cache of an import therefore stores each key under the cache's application ID:
 * `payments.receipts` and `paymentsEu.receipts` keep separate keys on one provider. The application's
 * own caches are unchanged.
 */
import type { CacheProvider } from "../cache/index.js";
import { CACHE_OPERATIONS } from "./cache-operations.js";

/**
 * The provider of an import's cache, which stores each key under the cache's application ID. Every
 * other property of the provider, its prototype's included, is read from the provider, and its
 * methods run on it. The result is a frozen plain object whose properties are all its own, since
 * the cache client copies the provider it is given.
 * @param source - The entry's provider.
 * @param cacheId - The cache's application ID, such as `paymentsEu.receipts`.
 * @returns A provider whose keyed operations scope the key.
 */
export function importCacheSource(source: unknown, cacheId: string): unknown {
  if (source === null || typeof source !== "object") return source;
  const provider = source as CacheProvider & Readonly<Record<string, unknown>>;
  const scoped: Record<PropertyKey, unknown> = {};
  const keyed = new Set<PropertyKey>(CACHE_OPERATIONS);
  for (const key of providerKeys(provider).filter((key) => !keyed.has(key)))
    Object.defineProperty(scoped, key, {
      enumerable: true,
      get: () => {
        const value: unknown = Reflect.get(provider, key, provider);
        return typeof value === "function" ? (value as () => unknown).bind(provider) : value;
      },
    });
  for (const operation of CACHE_OPERATIONS) {
    const method = provider[operation];
    if (typeof method !== "function") continue;
    Object.defineProperty(scoped, operation, {
      enumerable: true,
      value: (key: unknown, ...rest: unknown[]) =>
        (method as (...args: unknown[]) => unknown).call(
          provider,
          { cache: cacheId, key },
          ...rest,
        ),
    });
  }
  return Object.freeze(scoped);
}

/**
 * Every property of a provider and its prototypes, down to `Object.prototype`.
 * @param provider - The entry's provider.
 * @returns Each key once, the constructor left out.
 */
function providerKeys(provider: object): readonly PropertyKey[] {
  const keys = new Set<PropertyKey>();
  for (
    let level: object | null = provider;
    level !== null && level !== Object.prototype;
    level = Object.getPrototypeOf(level) as object | null
  )
    for (const key of Reflect.ownKeys(level)) if (key !== "constructor") keys.add(key);
  return [...keys];
}
