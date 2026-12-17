import type { Effect } from "effect";
import type {
  CheckProbePlan,
  EvaluatorOptions,
  EvaluatorResponse,
  GeneratedOutputs,
  LoadedToolingConfig,
  WatchDependencyIndex,
} from "../compiler/index.js";
import type { Diagnostic } from "relkit/diagnostics";
import type { CompilerRun } from "../compiler/typescript-compiler.js";
import type { CliAdapterError } from "../cli-errors.js";
import type { CacheOutcome, CheckCachePolicy } from "../cache/check-cache.types.js";
import type { CachedSeed } from "../cache/cache.types.js";
import type { TypecheckDigestRecord, TypecheckKey } from "../cache/typecheck-cache.types.js";
import type { DeferredTypecheck } from "./check-deferred.types.js";

/** Options for one deterministic project compilation; generation IDs isolate module imports. */
export interface CheckOptions {
  readonly projectRoot?: string;
  readonly configPath?: string;
  readonly config?: unknown;
  readonly generationId?: string;
  readonly timeoutMs?: number;
  readonly environmentAllowlist?: readonly string[];
  readonly networkAllowlist?: readonly string[];
  readonly signal?: AbortSignal;
  readonly mode?: "development" | "test" | "production";
  /**
   * False skips type-checking; `relkit dev` type-checks in a parallel watch process instead.
   * `deferred` publishes the check without its type-check and hands the type-check to
   * `onDeferredTypecheck`, so `relkit build` runs it beside the bundler (design D11).
   */
  readonly typecheck?: boolean | "deferred";
  /**
   * Receives the type-check of a `deferred` check.
   * @param typecheck - Runs the type-check and publishes the check again with its diagnostics.
   * @returns Completion once the type-check is kept.
   */
  readonly onDeferredTypecheck?: (typecheck: DeferredTypecheck) => Effect.Effect<void>;
  /** The key of the check's cache lookup, which the type-check digest starts from (design D10). */
  readonly typecheckKey?: TypecheckKey;
  /** The build output, which the type-check digest leaves out (design D10). */
  readonly buildDirectory?: string;
  /** Runs one stage of the check instead of all of it. */
  readonly stage?: CheckStage;
  /** How the check uses `.relkit/cache`; absent reads and stores nothing. */
  readonly cache?: CheckCachePolicy;
  /**
   * Replaces the one-shot evaluator child, as the warm development evaluator does.
   * @param options - Candidates and evaluator policy for this generation.
   * @returns The evaluator response.
   */
  readonly evaluate?: (
    options: EvaluatorOptions,
  ) => Effect.Effect<EvaluatorResponse, CliAdapterError>;
  /**
   * Receives the watch dependency index of a successful normalization.
   * @param index - Source ownership and reverse descriptor dependencies.
   */
  readonly onWatchIndex?: (index: WatchDependencyIndex) => void;
  /**
   * Receives the check after evaluation and before its type-check, for the cache to store.
   * @param check - The prepared check.
   */
  readonly onPrepared?: (check: PreparedCheck) => void;
  /**
   * The check worker's seed to store with the result, read after the check ran.
   * @returns The per-module evaluator output and watch index, or none when evaluation was partial.
   */
  readonly seed?: () => CachedSeed | undefined;
}

/** A check that waits for the compiler: plain data another process can finish. */
export interface PendingCheck {
  readonly projectRoot: string;
  readonly outputDirectory: string;
  /** Every diagnostic but the type check's. */
  readonly diagnostics: readonly Diagnostic[];
  readonly outputs: GeneratedOutputs;
  readonly graphHash?: string;
  readonly config: LoadedToolingConfig;
  readonly plan: CheckProbePlan;
  /** What the cache did for this check, for the stage that prints it. */
  readonly cache?: CacheOutcome;
  /** The type-check digest the compiler runs under, for the stage that stores its verdict. */
  readonly typecheck?: { readonly mode: string; readonly record: TypecheckDigestRecord };
}

/** A check whose sources are evaluated and whose type-check has not run. */
export type PreparedCheck = Omit<PendingCheck, "plan" | "typecheck">;

/** Part of a check that this process runs when the compiler runs between two processes. */
export type CheckStage =
  | {
      readonly kind: "prepare";
      /**
       * Present when the starter looked the check up first and handed it over: its auth gate
       * passed, and `damaged` tells whether its lookup removed a damaged entry.
       */
      readonly handedOver?: { readonly damaged: boolean };
      /**
       * Receives the prepared check instead of running the compiler.
       * @param check - Everything the last stage needs.
       * @param args - Compiler launcher and arguments to run in the project root.
       */
      readonly pending: (check: PendingCheck, args: readonly string[]) => void;
    }
  | {
      readonly kind: "finish";
      /** Reads the prepared check and the compiler's outcome. */
      readonly read: () => { readonly check: PendingCheck; readonly run: CompilerRun };
    }
  | {
      /**
       * Checks from the cache in the starter's own process: a hit completes here, the type-check
       * included; anything that would evaluate the project is handed back to the stages.
       */
      readonly kind: "lookup";
      /**
       * Tells the starter to run the check in stages; nothing is published.
       * @param damaged - Whether the lookup removed a damaged entry, for the stages' timings.
       */
      readonly handBack: (damaged: boolean) => void;
    };

/** The stage of a check that looks it up in the starter's own process. */
export type LookupStage = Extract<CheckStage, { readonly kind: "lookup" }>;

/** Source text and its portable path relative to the project. */
export interface CheckSource {
  readonly fileName: string;
  readonly text: string;
}
