/**
 * Lets one call about a member of a group run at a time (Labs, design D23), over every instance and
 * without a lock: a row is claimed before it looks at the others, so of two that meet at least one
 * sees the other. The older one stays and the newer one goes back, so that one of them always leaves.
 */
import { Clock, Effect, Random } from "effect";
import { DeliveryStore } from "./delivery-store.service.js";
import type { ClaimedDelivery, PreparedDelivery } from "./delivery.types.js";
import { BUSY_WAIT_MS, TURN_LOOK_MS, TURN_LOOKS } from "./limits.js";

/**
 * Waits until no other call about the same thing runs.
 * @param delivery - The claimed row.
 * @param isAboutSame - Whether the target of another row is about the same thing.
 * @returns Undefined once the call may be made; the change that puts the row back when it has to
 *   let another one go first.
 */
export const takeTurn = Effect.fn("NotificationsWorker.takeTurn")(function* (
  delivery: ClaimedDelivery,
  isAboutSame: (target: ClaimedDelivery["target"]) => boolean,
) {
  const store = yield* DeliveryStore;
  for (let look = 0; look < TURN_LOOKS; look += 1) {
    const now = new Date(yield* Clock.currentTimeMillis);
    const others = (yield* store.syncsUnderWay(delivery, now)).filter(({ target }) =>
      isAboutSame(target),
    );
    if (others.length === 0) return undefined;
    // One that waits for its next try can wait for hours, and until then every look is in vain.
    const next = others.find(({ state }) => state === "pending");
    if (next !== undefined) return yield* waitFor(delivery, next.nextAt);
    if (others.some(({ id }) => id < delivery.id)) return yield* waitFor(delivery);
    yield* Effect.sleep(TURN_LOOK_MS);
  }
  return yield* waitFor(delivery);
});

/**
 * Puts a row back because another call has to end first, which is no attempt of its own.
 * @param delivery - The claimed row.
 * @param nextTry - When the other call is made at the earliest; now by default.
 * @returns The change.
 */
export const waitFor = Effect.fn("NotificationsWorker.waitFor")(function* (
  { attempts, lastError }: ClaimedDelivery,
  nextTry?: Date,
) {
  const now = yield* Clock.currentTimeMillis;
  const start = Math.max(now, nextTry?.getTime() ?? now);
  const wait = BUSY_WAIT_MS * (1 + (yield* Random.next));
  const waiting: PreparedDelivery = {
    kind: "end",
    change: { state: "pending", attempts: attempts - 1, nextAt: new Date(start + wait), lastError },
  };
  return waiting;
});
