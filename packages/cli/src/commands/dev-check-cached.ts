/**
 * The cache's part of a development check (design D1, D6). With `reuse`, the parent process
 * looks the result up before the check worker starts; on a hit no worker and no evaluator start,
 * the stored check is restored, and it is published without a type-check, as the worker would.
 * On a miss the worker checks with `refresh`, which stores the result for the next start.
 */
import { Effect, Option } from "effect";
import { observeCli } from "../cli-runtime.js";
import { lookupCheckEffect } from "../cache/check-cache.js";
import { restoreCheckEffect } from "../cache/check-cache-writes.js";
import { recordLookupSpans } from "./check-cached.js";
import { completeCheck } from "./check-completion.js";
import type { DevChecker } from "./dev-check-client.types.js";
import type { DevCheckRequest } from "./dev-check.types.js";

/**
 * Checks a development generation through the cache when the request asks for it.
 * @param checker - The session's warm checker, started only on a miss.
 * @param request - Project root, generation identity and cache policy.
 * @returns The check result, with what the cache did when it was used.
 */
export const cachedDevelopmentCheckEffect = Effect.fn("Dev.cachedCheck")(function* (
  checker: DevChecker,
  request: DevCheckRequest,
) {
  if (request.cache !== "reuse") return yield* checker.check(request);
  const maybeLookup = yield* observeCli(
    "cache.lookup",
    lookupCheckEffect({ projectRoot: request.projectRoot, mode: "development" }),
  ).pipe(Effect.option);
  // Inputs that cannot be read cannot key a result: check without the cache.
  if (Option.isNone(maybeLookup)) return yield* checker.check({ ...request, cache: "off" });
  const lookup = maybeLookup.value;
  yield* recordLookupSpans(lookup);
  if (Option.isSome(lookup.check)) {
    const stored = lookup.check.value;
    // The worker started after "Ready" takes the stored evaluator output (design D6).
    if (stored.seed !== undefined)
      yield* checker.prime({
        projectRoot: request.projectRoot,
        modules: stored.seed.modules,
        watch: stored.seed.watch,
        hashes: lookup.key.hashes,
      });
    const prepared = yield* restoreCheckEffect(request.projectRoot, stored);
    return yield* completeCheck({ ...prepared, cache: lookup.outcome }, { typecheck: false });
  }
  const result = yield* checker.check({ ...request, cache: "refresh" });

  return { ...result, cache: lookup.outcome };
});
