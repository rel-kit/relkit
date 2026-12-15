import type { CheckResult } from "./check-result.js";
import type { TimingSpan } from "../timings/timings.types.js";
import type { CheckCachePolicy } from "../cache/check-cache.types.js";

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
  | { readonly id: number; readonly error: string };
