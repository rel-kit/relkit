/** The keyed operations of a cache provider, which a cache client guards and an import scopes. */

/** Each operation that takes a key as its first argument. */
export const CACHE_OPERATIONS = ["get", "set", "delete", "has", "getOrSet", "increment"] as const;
