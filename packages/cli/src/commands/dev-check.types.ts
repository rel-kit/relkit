import type { Failure } from "relkit/diagnostics/failure";
import type { CheckResult } from "./check-result.js";
import type { TimingSpan } from "../timings/timings.types.js";
import type { CheckCachePolicy } from "../cache/check-cache.types.js";
import type { CachedSeed } from "../cache/cache.types.js";

/** Data-only input for one development check, isolated from the stable HTTP proxy. */
export interface DevCheckRequest {
  readonly projectRoot: string;
  readonly generationId: string;
  /** Whether the reply carries the worker's `--timings` spans. */
  readonly timings?: boolean;
  /** How the check uses `.relkit/cache`; absent reads and stores nothing. */
  readonly cache?: CheckCachePolicy;
}

/** One request sent to the warm checker, correlated with its response. */
export interface DevCheckMessage extends DevCheckRequest {
  readonly id: number;
}

/** One result sent over the private parent/child IPC channel. */
export type DevCheckResponse =
  | {
      readonly id: number;
      readonly result: CheckResult;
      /** Candidates the warm evaluator imported again for this check. */
      readonly reimported?: readonly string[];
      /** Spans the worker recorded for this check, when the request asked for them. */
      readonly timings?: readonly TimingSpan[];
    }
  | { readonly id: number; readonly error: Failure };

/**
 * The seed a cached start hands to the check worker started after "Ready" (design D6): the
 * stored per-module evaluator output and watch index, and the content hash of every input file
 * at the lookup that found them.
 */
export interface DevCheckSeed {
  readonly projectRoot: string;
  readonly modules: CachedSeed["modules"];
  readonly watch: CachedSeed["watch"];
  /** `<root-relative path> <sha256>` lines of the lookup's key. */
  readonly hashes: readonly string[];
}

/** The message that seeds the worker; it is answered with `{ id, seeded: true }`. */
export interface DevCheckSeedMessage {
  readonly id: number;
  readonly seed: DevCheckSeed;
}
