/**
 * What becomes of a delivery after a call (Labs, design D8): the table of outcomes, as a function of
 * the answer. It writes nothing and reads no clock, so a test reads it as the table.
 */
import type { PushResult } from "../provider.types.js";
import type { ClaimedDelivery, DeliveryChange } from "./delivery.types.js";
import { MAX_ATTEMPTS } from "./limits.js";

const SECOND = 1_000;
const MINUTE = 60 * SECOND;

/** The waits after each failed call but the last. */
const WAITS_MS = [10 * SECOND, MINUTE, 5 * MINUTE, 30 * MINUTE, 120 * MINUTE] as const;

/** How much longer than its wait a delivery may wait, so that those that failed together part. */
const JITTER = 0.2;

/** The longest wait a provider can ask for; a longer one is a mistake of its answer. */
const MAX_WAIT_MS = 7 * 24 * 60 * MINUTE;

/** What the answer is read with. */
export interface OutcomeSetting {
  readonly delivery: ClaimedDelivery;
  readonly now: Date;
  /** From 0 to 1. */
  readonly random: number;
}

/**
 * What a delivery is written as after its call.
 * @param result - What the provider made of the call.
 * @param setting - The delivery, the time and a random number.
 * @returns The change. A refused connection is not the delivery's fault: it waits as before and the
 *   call does not count.
 */
export function changeAfter(result: PushResult, setting: OutcomeSetting): DeliveryChange {
  const { delivery } = setting;
  switch (result.status) {
    case "accepted":
      return { state: "sent", providerId: result.id ?? null, lastError: null };
    case "gone":
      return ended("skipped", result.reason);
    case "retry":
      return retried(result, setting);
    case "refused":
      return result.scope === "message"
        ? ended("failed", result.reason)
        : {
            state: "pending",
            attempts: delivery.attempts - 1,
            nextAt: delivery.nextAt,
            lastError: result.reason,
          };
  }
}

/**
 * A delivery that ends without an answer of its provider.
 * @param state - How it ended.
 * @param reason - Why, in RelKit's own words.
 * @returns The change.
 */
export function ended(state: "skipped" | "expired" | "failed", reason: string): DeliveryChange {
  return { state, providerId: null, lastError: reason };
}

function retried(
  result: Extract<PushResult, { status: "retry" }>,
  { delivery, now, random }: OutcomeSetting,
): DeliveryChange {
  const { reason } = result;
  const wait = WAITS_MS[delivery.attempts - 1];
  if (delivery.attempts >= MAX_ATTEMPTS || wait === undefined) return ended("failed", reason);

  const asked = Math.min(result.retryAfterMs ?? 0, MAX_WAIT_MS);
  const next = now.getTime() + Math.max(asked, wait * (1 + JITTER * random));
  // One that would wait past its worth ends as expired when that time comes, not after the wait.
  const worth = delivery.expiresAt?.getTime() ?? Number.POSITIVE_INFINITY;
  return {
    state: "pending",
    attempts: delivery.attempts,
    nextAt: new Date(Math.min(next, worth)),
    lastError: reason,
  };
}
