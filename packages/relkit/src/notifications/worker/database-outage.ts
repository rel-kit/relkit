/**
 * What the worker does while the database is away (Labs, design D8): it waits and goes on. One line
 * says so when it starts, not one for each try.
 */
import { Effect, Ref, Schedule } from "effect";
import type { DeliveryStoreError } from "./statement.js";
import { logDatabaseAway } from "./worker-log.js";

/** From one second to half a minute between two tries. */
const untilBack = Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("30 seconds")]);

/** Once a second for less than what is left of a lease after a call, so that the write still counts. */
const withinLease = { schedule: Schedule.spaced("1 second"), times: 20 } as const;

/**
 * Repeats work until the database runs it.
 * @typeParam Value - Its result.
 * @param work - Statements that can run again.
 * @returns The result of the first run that ends.
 */
export function waitingForDatabase<Value, Needs>(
  work: Effect.Effect<Value, DeliveryStoreError, Needs>,
): Effect.Effect<Value, never, Needs> {
  return Effect.gen(function* () {
    const reported = yield* Ref.make(false);
    const report = Effect.fn("NotificationsWorker.reportOutage")(function* (
      error: DeliveryStoreError,
    ) {
      if (!(yield* Ref.getAndSet(reported, true))) yield* logDatabaseAway(error);
    });
    return yield* work.pipe(Effect.tapError(report), Effect.retry(untilBack), Effect.orDie);
  });
}

/**
 * Tries again to write the outcome of a call, which cannot be asked for twice.
 * @typeParam Value - Its result.
 * @param write - The statement.
 * @returns Its result, or its failure when the lease is about to end.
 */
export function finishingWrite<Value>(
  write: Effect.Effect<Value, DeliveryStoreError>,
): Effect.Effect<Value, DeliveryStoreError> {
  return Effect.retry(write, withinLease);
}
