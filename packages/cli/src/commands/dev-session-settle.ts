/**
 * The moment a `relkit dev` session has settled after "Ready": the check worker started after
 * readiness has checked once, so a save takes the warm path, and the parallel type-check has
 * finished its first pass. It is logged at debug level as `dev.session.settled`, and `--timings`
 * prints it as one more line after the start's report, which the development-loop benchmark
 * waits for before its saves.
 */
import { Clock, Effect } from "effect";
import type { DevLog } from "./dev.types.js";
import { presentSettledEffect } from "../timings/timings-present.js";

/** What settles a session. */
export interface SessionSettling {
  /** Starts and warms the check worker; its failure is left to the first save to report. */
  readonly worker: Effect.Effect<void, unknown>;
  /** Completes when the type-check's first pass ended, or at once without a type-check. */
  readonly typecheck: Effect.Effect<void>;
  readonly log: DevLog;
  /** Standard error sink of the `--timings` line. */
  readonly write: (line: string) => void;
}

/**
 * Waits for the worker and the type-check, then reports how long after "Ready" each was up.
 * @param settling - Worker warm-up, type-check first pass, log and sink.
 * @returns Completion once both are up; it never fails.
 */
export const settleSessionEffect = Effect.fn("Dev.settle")(function* (settling: SessionSettling) {
  const readyAt = yield* Clock.currentTimeMillis;
  const since = (effect: Effect.Effect<void, unknown>) =>
    Effect.ignore(effect).pipe(
      Effect.andThen(Clock.currentTimeMillis),
      Effect.map((at) => at - readyAt),
    );
  const [worker, typecheck] = yield* Effect.all(
    [since(settling.worker), since(settling.typecheck)],
    { concurrency: 2 },
  );
  const settled = { afterReady: Math.max(worker, typecheck), worker, typecheck };
  settling.log({ level: "debug", event: "dev.session.settled", fields: { ...settled } });
  yield* presentSettledEffect(settling.write, settled);
});
