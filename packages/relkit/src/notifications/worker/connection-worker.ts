/**
 * The deliveries of one connection (Labs, design D8). It looks for due rows, takes a slot, claims a
 * row and starts its call, so nothing is claimed that must wait for a slot with its lease running.
 * Each call ends on its own: a row that fails leaves the others alone, and a slow provider holds up
 * no other connection.
 */
import { Cause, Clock, Effect, FiberSet, Latch, Random, Ref, Semaphore } from "effect";
import { changeAfter } from "./delivery-outcome.js";
import { DeliveryStore } from "./delivery-store.service.js";
import type {
  ClaimedDelivery,
  DeliveryChange,
  DeliveryRow,
  PreparedDelivery,
  PushConnection,
} from "./delivery.types.js";
import { BATCH, CALL_TIMEOUT_MS, CONNECTION_PAUSE_MS, MAX_CALLS, POLL_MS } from "./limits.js";
import { callProvider } from "./provider-call.js";
import { makePushPreparation } from "./push-delivery.js";
import type { DeliveryStoreError } from "./statement.js";
import { prepareSync } from "./sync-delivery.js";
import { logConnectionRefused, logDeliveryFault, logSyncFailed } from "./worker-log.js";
import { finishingWrite, waitingForDatabase } from "./database-outage.js";

/** The kinds of call the worker makes. A row of another kind waits for a version that makes it. */
const KINDS: readonly DeliveryRow["kind"][] = ["push", "join", "leave", "forget", "cancel"];

/** How a connection is worked on. */
interface ConnectionWorkerOptions {
  /** The calls that run at the same time. With one, no call meets another about the same member, so
   * none is put back for later. */
  readonly maxCalls?: number;
}

/** The deliveries of one connection. */
export type ConnectionWorker = Effect.Success<ReturnType<typeof makeConnectionWorker>>;

/**
 * Makes the worker of one connection.
 * @param connection - The entry.
 * @param options - How many calls run at the same time.
 * @returns `run`, which delivers until it is interrupted; `drain`, which delivers what is due now, and
 *   what that puts in its place;
 *   `wake`, which makes `run` look at once; and `settled`, which waits for the calls that run.
 *   Interrupting `run` ends no call.
 */
export const makeConnectionWorker = Effect.fn("NotificationsWorker.connection")(function* (
  connection: PushConnection,
  { maxCalls = MAX_CALLS }: ConnectionWorkerOptions = {},
) {
  const store = yield* DeliveryStore;
  const slots = yield* Semaphore.make(maxCalls);
  const calls = yield* FiberSet.make<void>();
  const work = yield* Latch.make(false);
  const pausedUntil = yield* Ref.make(0);
  const deliver = yield* makeDelivery(connection, pausedUntil, work);

  const isPaused = Effect.zipWith(
    Ref.get(pausedUntil),
    Clock.currentTimeMillis,
    (until, now) => now < until,
  );
  // Between the claim and the start of its call nothing may stop the worker, or the row would wait
  // for its lease to end.
  const start = Effect.fn("NotificationsWorker.start")((row: DeliveryRow) =>
    Effect.uninterruptibleMask((restore) =>
      Effect.gen(function* () {
        yield* restore(Semaphore.take(slots, 1));
        const claimed = (yield* isPaused)
          ? undefined
          : yield* store
              .claim(row, new Date(yield* Clock.currentTimeMillis))
              .pipe(Effect.onError(() => Semaphore.release(slots, 1)));
        if (claimed === undefined) {
          yield* Semaphore.release(slots, 1);
          return false;
        }
        yield* FiberSet.run(
          calls,
          deliver(claimed).pipe(Effect.ensuring(Semaphore.release(slots, 1))),
        );
        return true;
      }),
    ),
  );
  const pass = Effect.gen(function* () {
    if (yield* isPaused) return false;
    const now = new Date(yield* Clock.currentTimeMillis);
    const due = yield* store.due({ connection: connection.key, kinds: KINDS, now, limit: BATCH });
    const claimed = yield* Effect.forEach(due, start);

    // When other instances took them all, looking again at once would only compete with them.
    return claimed.includes(true);
  });
  const passes = pass.pipe(Effect.repeat({ while: (found) => found }));
  const settled = FiberSet.awaitEmpty(calls);

  // Closed before the look, so a wake-up during it counts.
  const look = Effect.andThen(Latch.close(work), waitingForDatabase(passes));
  const rest = Effect.raceFirst(Effect.sleep(POLL_MS), work.await);
  return {
    run: look.pipe(Effect.andThen(rest), Effect.forever),
    // A call can put others in its place, so it looks again once those that run have ended.
    drain: pass.pipe(
      Effect.tap(() => settled),
      Effect.repeat({ while: (found) => found }),
      Effect.asVoid,
    ),
    wake: () => void Latch.openUnsafe(work),
    settled,
  };
});

/** What one claimed delivery goes through: the look at the tables, the call and the outcome. */
const makeDelivery = Effect.fn("NotificationsWorker.makeDelivery")(function* (
  connection: PushConnection,
  pausedUntil: Ref.Ref<number>,
  work: Latch.Latch,
) {
  const store = yield* DeliveryStore;
  const preparePush = yield* makePushPreparation(connection);

  const settle = Effect.fn("NotificationsWorker.settle")(function* (
    delivery: ClaimedDelivery,
    change: DeliveryChange,
  ) {
    const now = new Date(yield* Clock.currentTimeMillis);
    const settled = yield* finishingWrite(store.settle(delivery, change, now));
    if (settled || delivery.kind !== "push") return;
    const providerId = change.state === "sent" ? change.providerId : null;
    yield* finishingWrite(store.settleCancelled(delivery, providerId));
  });
  const pause = Effect.fn("NotificationsWorker.pause")(function* () {
    const now = yield* Clock.currentTimeMillis;
    const first = yield* Ref.modify(pausedUntil, (until) => [
      now >= until,
      now + CONNECTION_PAUSE_MS,
    ]);
    // The calls that ran beside the first one are refused too, and one line says it for all.
    if (first) yield* logConnectionRefused(connection.key);
  });
  const finish = Effect.fn("NotificationsWorker.finish")(function* (
    delivery: ClaimedDelivery,
    change: DeliveryChange,
    group?: string,
  ) {
    if (change.state === "failed" && delivery.kind !== "push")
      yield* logSyncFailed(delivery, { group, reason: change.lastError });
    yield* settle(delivery, change);
  });

  const deliver = Effect.fn("NotificationsWorker.deliver")(function* (delivery: ClaimedDelivery) {
    const prepare: Effect.Effect<PreparedDelivery, DeliveryStoreError, DeliveryStore> =
      delivery.kind === "push" ? preparePush(delivery) : prepareSync(connection, delivery);
    const prepared = yield* prepare.pipe(Effect.provideService(DeliveryStore, store));
    const started = yield* Clock.currentTimeMillis;
    if (prepared.kind === "end") return yield* finish(delivery, prepared.change);
    if (prepared.kind === "expand") {
      yield* finishingWrite(store.expand(delivery, prepared.calls, new Date(started)));
      return yield* Effect.asVoid(work.open);
    }

    // After slow reads the lease would end during the call, and another instance would call too.
    if (started + CALL_TIMEOUT_MS >= delivery.leaseUntil.getTime()) return undefined;
    const { call } = prepared;
    const result = yield* callProvider(connection, delivery, call);

    if (result.status === "refused" && result.scope === "connection") yield* pause();
    if (result.status === "gone" && call.device !== undefined)
      yield* finishingWrite(store.removeDevice(call.device.id, call.device.addressHash));
    const random = yield* Random.next;
    const now = new Date(yield* Clock.currentTimeMillis);
    return yield* finish(delivery, changeAfter(result, { delivery, now, random }), call.group);
  });
  // A delivery that is not settled is taken again when its lease ends.
  return (delivery: ClaimedDelivery): Effect.Effect<void> =>
    deliver(delivery).pipe(
      Effect.catchCause((cause) =>
        Cause.hasInterruptsOnly(cause) ? Effect.void : logDeliveryFault(delivery, cause),
      ),
    );
});
