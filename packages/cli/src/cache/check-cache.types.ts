/** Contracts of a check's use of the project cache. */
import type { Option } from "effect";
import type { CachedCheck } from "./cache.types.js";

/**
 * How one check uses the cache: `reuse` reads a stored result and stores a new one, `refresh`
 * only stores (`--no-cache`), and `off` does neither.
 */
export type CheckCachePolicy = "reuse" | "refresh" | "off";

/** What the cache did for one check, for the output line and the timings. */
export type CacheOutcome =
  | {
      /** A stored result was used; no module was evaluated. */
      readonly kind: "hit";
      /** Input files the digest covered, all unchanged. */
      readonly files: number;
    }
  | {
      /** No usable result; the check ran. */
      readonly kind: "miss";
      /** Input files the digest covered. */
      readonly files: number;
      /** Whether a damaged entry was found and removed. */
      readonly damaged: boolean;
    };

/** The key of a check's inputs, as computed before it runs. */
export interface CheckKey {
  /** Build identity digest. */
  readonly identity: string;
  /** Inputs digest, the mode included. */
  readonly inputs: string;
  /** Inputs digest without the identity record. */
  readonly sources: string;
  /** Number of input files. */
  readonly files: number;
  /** Linked packages that were stamped. */
  readonly linked: number;
  /** Whether the configuration reads the environment where no view records it. */
  readonly wholeEnvironment: boolean;
  /** One `<root-relative path> <sha256>` line per input file, as hashed for this key. */
  readonly hashes: readonly string[];
}

/** The outcome of a lookup. */
export interface CheckLookup {
  /** The key computed for the current sources. */
  readonly key: CheckKey;
  /** What happened. */
  readonly outcome: CacheOutcome;
  /** The stored check on a hit. */
  readonly check: Option.Option<CachedCheck>;
}
