/**
 * Runs a check through the project cache (design D1, D3). With `reuse`, the stored result of
 * the current sources is restored and completed as a fresh one would be, so no module is
 * evaluated. Otherwise the check runs as it does without a cache, its environment reads and
 * extra file writes are recorded, and a check that found no error is stored under the key
 * computed before it ran. The type-check is not stored here: both paths pass the key on, and the
 * type-check's own verdict is kept under a digest that starts from it (`check-typecheck.ts`).
 */
import { Effect, Option } from "effect";
import { observeCli } from "../cli-runtime.js";
import { CliCompiler } from "../services/compiler.service.js";
import { recordReportedSpans } from "../timings/timings.service.js";
import { checkKeyEffect, lookupCheckEffect, storeCheckEffect } from "../cache/check-cache.js";
import type { CheckCacheRequest } from "../cache/check-cache.js";
import { recordingCompiler, restoreCheckEffect } from "../cache/check-cache-writes.js";
import { CheckEnvironmentReads } from "../cache/check-environment.js";
import type { CacheOutcome, CheckLookup } from "../cache/check-cache.types.js";
import type { TypecheckKey } from "../cache/typecheck-cache.types.js";
import { completeCheck, unpublishedResult } from "./check-completion.js";
import type { CheckOptions, CheckStage, LookupStage, PreparedCheck } from "./check.types.js";
import type { CheckResult } from "./check-result.types.js";

/**
 * Checks through the cache.
 * @typeParam E - Failures of the uncached check.
 * @typeParam R - Services of the uncached check.
 * @param request - Project root, check options with a cache policy other than `off`, and the
 *   uncached check to run on a miss.
 * @returns The check result with what the cache did.
 */
export function cachedCheckEffect<E, R>(request: {
  readonly projectRoot: string;
  readonly options: CheckOptions;
  readonly run: (options: CheckOptions) => Effect.Effect<CheckResult, E, R>;
}) {
  return Effect.gen(function* () {
    const { projectRoot, options } = request;
    const target: CheckCacheRequest = {
      projectRoot,
      mode: options.mode ?? "development",
      configPath: options.configPath,
    };
    const maybeLookup = yield* observeCli("cache.lookup", lookupOrKey(target, options)).pipe(
      Effect.option,
    );
    // A lookup in the starter evaluates nothing: the stages do, so their memory does not add up.
    const { stage } = options;
    const hit = Option.flatMap(maybeLookup, (lookup) => lookup.check);
    if (stage?.kind === "lookup" && Option.isNone(hit))
      return yield* handBack(stage, { projectRoot, damaged: wasDamaged(maybeLookup) });
    // Inputs that cannot be read cannot key a result: check without the cache.
    if (Option.isNone(maybeLookup)) return yield* request.run({ ...options, cache: "off" });
    const lookup = withHandedOverDamage(maybeLookup.value, stage);
    yield* recordLookupSpans(lookup);
    if (Option.isSome(lookup.check)) {
      const prepared = yield* restoreCheckEffect(projectRoot, lookup.check.value);
      return yield* completeCheck(
        { ...prepared, cache: lookup.outcome },
        { ...options, typecheckKey: typecheckKeyOf(lookup) },
      );
    }
    return yield* freshCheck({ ...request, target, lookup });
  });
}

/**
 * Hands a check that the cache cannot answer back from the starter's process to the stages.
 * @param stage - The starter's lookup stage.
 * @param handed - Absolute project root, and whether the lookup removed a damaged entry.
 * @returns A result nothing reads: the stages publish the check.
 */
export function handBack(
  stage: LookupStage,
  handed: { readonly projectRoot: string; readonly damaged: boolean },
): Effect.Effect<CheckResult> {
  return Effect.sync(() => {
    stage.handBack(handed.damaged);
    return unpublishedResult({ projectRoot: handed.projectRoot });
  });
}

/**
 * Tells whether a lookup removed a damaged entry.
 * @param maybeLookup - The lookup, none when the key could not be computed.
 * @returns True for a miss that removed a damaged entry.
 */
function wasDamaged(maybeLookup: Option.Option<CheckLookup>): boolean {
  return Option.exists(maybeLookup, ({ outcome }) => outcome.kind === "miss" && outcome.damaged);
}

/**
 * Keeps the damage the starter's lookup found: it removed the entry, so the stage that
 * looks up again sees a plain miss.
 * @param lookup - This process's lookup.
 * @param stage - The check's stage.
 * @returns The lookup, its miss marked damaged when the starter's was.
 */
function withHandedOverDamage(lookup: CheckLookup, stage: CheckStage | undefined): CheckLookup {
  const { outcome } = lookup;
  if (stage?.kind !== "prepare" || stage.handedOver?.damaged !== true || outcome.kind !== "miss")
    return lookup;
  return { ...lookup, outcome: { ...outcome, damaged: true } };
}

/**
 * The part of a lookup's key the type-check digest starts from (design D10).
 * @param lookup - The lookup.
 * @returns Build identity and the input digest without the identity record.
 */
function typecheckKeyOf(lookup: CheckLookup): TypecheckKey {
  return { identity: lookup.key.identity, sources: lookup.key.sources };
}

/**
 * Adds the lookup's outcome, and the linked packages it stamped, to `--timings`.
 * @param lookup - The lookup.
 * @returns Completion once the lines are recorded.
 */
export function recordLookupSpans(lookup: CheckLookup) {
  const { key } = lookup;
  return recordReportedSpans([
    { name: "cache.outcome", duration: 0, detail: outcomeText(lookup.outcome) },
    ...(key.linked > 0
      ? [{ name: "cache.linked", duration: 0, detail: `${key.linked}, stamped` }]
      : []),
  ]);
}

/**
 * Names a lookup's outcome for `--timings`.
 * @param outcome - What the lookup found.
 * @returns `hit`, `miss`, or `miss (damaged entry removed)`.
 */
function outcomeText(outcome: CacheOutcome): string {
  if (outcome.kind === "hit") return "hit";
  return outcome.damaged ? "miss (damaged entry removed)" : "miss";
}

/**
 * Looks the check up, or with `refresh` only computes the key a store needs.
 * @param target - Project, mode and configuration module.
 * @param options - Check options and their cache policy.
 * @returns The lookup.
 */
function lookupOrKey(target: CheckCacheRequest, options: CheckOptions) {
  if (options.cache === "reuse") return lookupCheckEffect(target);
  return checkKeyEffect(target).pipe(
    Effect.map((key): CheckLookup => ({
      key,
      outcome: { kind: "miss", files: key.files, damaged: false },
      check: Option.none(),
    })),
  );
}

/**
 * Runs the uncached check, recording what the cache needs, and stores its result.
 * @param request - The uncached check, its options, the cache target and the lookup.
 * @returns The check result with the miss recorded on it.
 */
function freshCheck<E, R>(request: {
  readonly options: CheckOptions;
  readonly run: (options: CheckOptions) => Effect.Effect<CheckResult, E, R>;
  readonly target: CheckCacheRequest;
  readonly lookup: CheckLookup;
}) {
  return Effect.gen(function* () {
    const { options, target, lookup } = request;
    const compiler = yield* CliCompiler;
    const reads = new Set<string>();
    const writes = new Map<string, string>();
    let maybePrepared: Option.Option<PreparedCheck> = Option.none();
    const result = yield* request
      .run({
        ...options,
        typecheckKey: typecheckKeyOf(lookup),
        ...withOutcome(options.stage, lookup.outcome),
        onPrepared: (check) => {
          maybePrepared = Option.some(check);
          options.onPrepared?.(check);
        },
      })
      .pipe(
        Effect.provideService(CliCompiler, recordingCompiler(compiler, writes)),
        Effect.provideService(CheckEnvironmentReads, reads),
      );
    if (Option.isSome(maybePrepared))
      yield* storeCheckEffect({
        ...target,
        key: lookup.key,
        // The evaluator child sees only its allowlist, so those names stand for its reads.
        environment: [...reads, ...(options.environmentAllowlist ?? [])],
        prepared: maybePrepared.value,
        writes,
        seed: options.seed?.(),
      });
    return { ...result, cache: lookup.outcome };
  });
}

/**
 * Carries the cache outcome to the stage that publishes a check another process type-checks.
 * @param stage - The check's stage, if it runs in stages.
 * @param outcome - What the cache did.
 * @returns Options that replace a prepare stage with one that adds the outcome.
 */
function withOutcome(stage: CheckStage | undefined, outcome: CacheOutcome) {
  if (stage?.kind !== "prepare") return {};
  return {
    stage: {
      ...stage,
      pending: (check, args) => stage.pending({ ...check, cache: outcome }, args),
    } satisfies CheckStage,
  };
}
