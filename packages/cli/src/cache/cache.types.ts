/** Contracts of the project cache service and the stored check it holds. */
import type { Effect, Option, Schema } from "effect";
import type { CliAdapterError } from "../cli-errors.js";
import type { CacheEntryDamaged, CacheEntryUnreadable } from "./cache.errors.js";
import type {
  cacheEntrySchema,
  cacheIndexSchema,
  cachedCheckSchema,
  cachedSeedSchema,
} from "./cache.schemas.js";

/** One index entry. */
export type CacheEntry = Schema.Schema.Type<typeof cacheEntrySchema>;

/** The whole index. */
export type CacheIndex = Schema.Schema.Type<typeof cacheIndexSchema>;

/** A stored check, before its type-check. */
export type CachedCheck = Schema.Schema.Type<typeof cachedCheckSchema>;

/** The development check worker's seed stored with a check. */
export type CachedSeed = Schema.Schema.Type<typeof cachedSeedSchema>;

/** The check modes the cache keeps one entry for. */
export type CacheMode = "development" | "test" | "production";

/** Selects one entry of one project's cache. */
export interface CacheSlot {
  /** Absolute project root; the cache is `.relkit/cache` under it. */
  readonly projectRoot: string;
  /** Check mode the entry belongs to. */
  readonly mode: CacheMode;
}

/** An entry to store with its payload. */
export interface CacheStoreRequest extends CacheSlot {
  /** The entry, without the payload hash the service computes. */
  readonly entry: Omit<CacheEntry, "payload">;
  /** The check result to store. */
  readonly check: CachedCheck;
}

/** Names one record kept in the cache directory. */
export interface CacheRecordRequest {
  /** Absolute project root. */
  readonly projectRoot: string;
  /** Path inside `.relkit/cache`, such as `build.json`. */
  readonly file: string;
}

/** What one cache read can fail with; every caller treats both as a miss. */
export type CacheReadError = CacheEntryDamaged | CacheEntryUnreadable;

/** Storage of check results in `.relkit/cache`, written atomically and verified on read. */
export interface CacheCapabilities {
  /**
   * Reads the entry of one mode from the index.
   * @param slot - Project and mode.
   * @returns The entry, none when there is no index or no entry for the mode, or a read failure.
   */
  readonly entry: (slot: CacheSlot) => Effect.Effect<Option.Option<CacheEntry>, CacheReadError>;
  /**
   * Reads and verifies the payload an entry names.
   * @param request - Project root and the entry.
   * @returns The stored check, verified against the entry's hash and parsed with its schema.
   */
  readonly payload: (request: {
    readonly projectRoot: string;
    readonly entry: CacheEntry;
  }) => Effect.Effect<CachedCheck, CacheReadError>;
  /**
   * Stores a payload, then the index naming it, then removes payloads no entry names.
   * @param request - Project, mode, entry and payload.
   * @returns Completion once the new index is in place; an interruption leaves the old one.
   */
  readonly store: (request: CacheStoreRequest) => Effect.Effect<void, CliAdapterError>;
  /**
   * Removes the entry of one mode, and the whole index when it cannot be parsed.
   * @param slot - Project and mode.
   * @returns Completion; a missing cache is not a failure.
   */
  readonly remove: (slot: CacheSlot) => Effect.Effect<void, CliAdapterError>;
  /**
   * Reads a record kept beside the check entries, such as a type-check verdict or `build.json`.
   * @param request - Project root and the file's path inside the cache directory.
   * @returns The text; none when absent; an unreadable file is a typed failure.
   */
  readonly readRecord: (
    request: CacheRecordRequest,
  ) => Effect.Effect<Option.Option<string>, CacheReadError>;
  /**
   * Writes such a record atomically.
   * @param request - Project root, the file's path inside the cache directory and its text.
   * @returns Completion once the file is in place.
   */
  readonly writeRecord: (
    request: CacheRecordRequest & { readonly text: string },
  ) => Effect.Effect<void, CliAdapterError>;
  /**
   * Removes such a record; a record that is already gone is not a failure.
   * @param request - Project root and the file's path inside the cache directory.
   * @returns Completion.
   */
  readonly removeRecord: (request: CacheRecordRequest) => Effect.Effect<void, CliAdapterError>;
  /**
   * Deletes `.relkit/cache` and nothing else.
   * @param projectRoot - Absolute project root.
   * @returns Completion; a missing cache is not a failure.
   */
  readonly clear: (projectRoot: string) => Effect.Effect<void, CliAdapterError>;
}
