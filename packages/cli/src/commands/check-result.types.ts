import type { GeneratedOutputs, LoadedToolingConfig } from "../compiler/index.js";
import type { Diagnostic } from "relkit/diagnostics";
import type { CacheOutcome } from "../cache/check-cache.types.js";

/** Compilation outcome; failed compilations never publish an activatable manifest. */
export interface CheckResult {
  readonly ok: boolean;
  readonly activatable: boolean;
  readonly projectRoot: string;
  readonly generatedDirectory: string;
  readonly graphHash?: string;
  readonly diagnostics: readonly Diagnostic[];
  readonly outputs: GeneratedOutputs;
  readonly config?: LoadedToolingConfig;
  /** What the cache did for this check, when it was asked to use it. */
  readonly cache?: CacheOutcome;
}
