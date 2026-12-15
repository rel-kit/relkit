/**
 * Decides whether a stored check fits the current sources, and stores a new one (design D3, D7).
 * A lookup computes the key (build identity and input digest), reads the entry of the mode,
 * compares the environment digest of the names the entry recorded, and reads the verified
 * payload. Every failure is a miss: a damaged entry or one from another build is removed, an
 * unreadable one is left. A store recomputes the key after the check and stores nothing when a
 * file changed while it ran, or when the check found an error.
 */
import { relative } from "node:path";
import { Array, Effect, Option, Order } from "effect";
import { applyCheckLevels } from "../compiler/check-levels.js";
import { IDENTITY_MOVED } from "../commands/check-identity-moves.js";
import type { PreparedCheck } from "../commands/check.types.js";
import { CliCache } from "./cache.service.js";
import type { CacheEntry, CacheMode, CachedCheck, CachedSeed } from "./cache.types.js";
import { environmentDigest, WHOLE_ENVIRONMENT } from "./check-environment.js";
import { checkIdentityEffect } from "./check-identity.js";
import { checkInputsEffect } from "./check-inputs.js";
import type { CheckKey, CheckLookup } from "./check-cache.types.js";

/** Selects the inputs of one check. */
export interface CheckCacheRequest {
  /** Absolute project root. */
  readonly projectRoot: string;
  /** Check mode, part of the key. */
  readonly mode: CacheMode;
  /** Configuration module, relative to the root, when not `relkit.config.ts`. */
  readonly configPath?: string | undefined;
}

/**
 * Computes the key of the current sources.
 * @param request - Project, mode and configuration module.
 * @returns Identity and input digests, with the counts the output reports.
 */
export const checkKeyEffect = Effect.fn("Cache.checkKey")(function* (request: CheckCacheRequest) {
  const [identity, inputs] = yield* Effect.all(
    [checkIdentityEffect(request.projectRoot), checkInputsEffect(request)],
    { concurrency: 2 },
  );

  return {
    identity: identity.digest,
    inputs: inputs.digest,
    sources: inputs.sources,
    files: inputs.files,
    linked: identity.linked,
    wholeEnvironment: inputs.wholeEnvironment,
    hashes: inputs.hashes,
  } satisfies CheckKey;
});

/**
 * Looks up the stored check of the current sources.
 * @param request - Project, mode and configuration module.
 * @returns The key, the outcome and, on a hit, the stored check; never fails on cache trouble.
 */
export const lookupCheckEffect = Effect.fn("Cache.lookupCheck")(function* (
  request: CheckCacheRequest,
) {
  const cache = yield* CliCache;
  const key = yield* checkKeyEffect(request);
  const slot = { projectRoot: request.projectRoot, mode: request.mode };
  const miss = (damaged: boolean): CheckLookup => ({
    key,
    outcome: { kind: "miss", files: key.files, damaged },
    check: Option.none(),
  });
  // A damaged entry never verifies, so it goes; an unreadable one may be sound.
  const removed = cache.remove(slot).pipe(Effect.ignore, Effect.as(miss(true)));
  const lookup = Effect.gen(function* () {
    const maybeEntry = yield* cache.entry(slot);
    if (Option.isNone(maybeEntry)) return miss(false);
    const entry = maybeEntry.value;
    if (entry.identity !== key.identity)
      return yield* cache.remove(slot).pipe(Effect.ignore, Effect.as(miss(false)));
    if (!fits(entry, key)) return miss(false);
    const check = yield* cache.payload({ projectRoot: request.projectRoot, entry });

    return {
      key,
      outcome: { kind: "hit", files: key.files },
      check: Option.some(check),
    } satisfies CheckLookup;
  });
  return yield* lookup.pipe(
    Effect.catchTag("CacheEntryDamaged", () => removed),
    Effect.catchTag("CacheEntryUnreadable", () => Effect.succeed(miss(false))),
  );
});

/**
 * Tells whether an entry was stored for the current inputs and environment.
 * @param entry - Stored entry of the same build identity.
 * @param key - Current key.
 * @returns True when the inputs match and the recorded variables have the same values.
 */
function fits(entry: CacheEntry, key: CheckKey): boolean {
  return (
    entry.inputs === key.inputs &&
    environmentDigest(entry.environment.names) === entry.environment.digest
  );
}

/**
 * Stores a check that found no error, under the key computed before it ran.
 * @param request - Project, mode, the key from before the check, the variable names it read and
 *   the prepared check with the files it wrote.
 * @returns Completion; a failed write is not the check's failure and is only logged.
 */
export const storeCheckEffect = Effect.fn("Cache.storeCheck")(function* (
  request: CheckCacheRequest & {
    readonly key: CheckKey;
    readonly environment: readonly string[];
    readonly prepared: PreparedCheck;
    readonly writes: ReadonlyMap<string, string>;
    readonly seed?: CachedSeed | undefined;
  },
) {
  const { prepared } = request;
  const levelled = applyCheckLevels(prepared.diagnostics, prepared.config.check);
  if (levelled.some((diagnostic) => diagnostic.severity === "error")) return;
  const maybeAfter = yield* checkKeyEffect(request).pipe(Effect.option);
  if (Option.isNone(maybeAfter)) return;
  const after = maybeAfter.value;
  // A file that changed while the check ran: the result may not match either version. The
  // identity record is the exception: the check rewrote it to its own descriptors, and against
  // that record the next check finds nothing moved, so the result is stored for it without
  // the moves this run reported.
  if (after.sources !== request.key.sources || after.identity !== request.key.identity) return;
  const read = after.wholeEnvironment
    ? [...request.environment, WHOLE_ENVIRONMENT]
    : request.environment;
  const names = Array.sort(Array.dedupe(read), Order.String);
  const cache = yield* CliCache;
  yield* cache
    .store({
      projectRoot: request.projectRoot,
      mode: request.mode,
      entry: {
        identity: after.identity,
        inputs: after.inputs,
        environment: { names, digest: environmentDigest(names) },
        files: after.files,
      },
      check: cachedCheckOf(
        request.projectRoot,
        {
          ...prepared,
          diagnostics: prepared.diagnostics.filter(({ code }) => code !== IDENTITY_MOVED),
        },
        request.writes,
        request.seed,
      ),
    })
    .pipe(
      Effect.catchTag("CliAdapterError", (error) =>
        Effect.logDebug("The check result was not stored in the cache.", error.message),
      ),
    );
});

/**
 * Turns a prepared check into the stored form, with root-relative paths.
 * @param projectRoot - Absolute project root.
 * @param prepared - The check before its type-check.
 * @param writes - Absolute paths and texts of the files it wrote.
 * @returns The payload.
 */
function cachedCheckOf(
  projectRoot: string,
  prepared: PreparedCheck,
  writes: ReadonlyMap<string, string>,
  seed: CachedSeed | undefined,
): CachedCheck {
  return {
    diagnostics: prepared.diagnostics,
    outputs: prepared.outputs,
    ...(prepared.graphHash === undefined ? {} : { graphHash: prepared.graphHash }),
    config: prepared.config,
    writes: [...writes].map(([path, text]) => ({
      path: relative(projectRoot, path).replaceAll("\\", "/"),
      text,
    })),
    ...(seed === undefined ? {} : { seed }),
  };
}
