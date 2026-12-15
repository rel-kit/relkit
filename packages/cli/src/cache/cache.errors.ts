/**
 * Failures of reading the project cache. Both mean the same to every caller: the entry is
 * not used and the command runs as a miss. A damaged entry is also removed, since it will
 * never verify; an unreadable one is left alone, since the cause may pass (a permission, a
 * busy disk) and the entry itself may be sound.
 */
import { Data } from "effect";
import type { CliAdapterError } from "../cli-errors.js";

/** A cache file that exists but does not verify: wrong hash, cut short, unknown format. */
export class CacheEntryDamaged extends Data.TaggedError("CacheEntryDamaged")<{
  /** Cache-relative path of the file that failed verification, such as `index.json`. */
  readonly file: string;
  /** What failed: the recorded hash, the schema, or the index's format version. */
  readonly reason: "hash" | "schema" | "format" | "missing";
}> {}

/** A cache file the filesystem could not read. */
export class CacheEntryUnreadable extends Data.TaggedError("CacheEntryUnreadable")<{
  /** Cache-relative path of the file that could not be read. */
  readonly file: string;
  /** The filesystem failure; its message may name a path of the project, never a value. */
  readonly cause: CliAdapterError;
}> {}
