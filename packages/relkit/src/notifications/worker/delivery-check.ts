/**
 * The second look at a push when its time comes (Labs, design D8). Since the send the user may have
 * seen the notification, turned its push off, signed out of the device or let the push outlive its
 * worth; then no provider is called.
 */
import { Effect } from "effect";
import { descriptorsNamed } from "../../invocation/descriptor-names.js";
import { takesAddress } from "../configured-push.js";
import type { NotificationDescriptorAny } from "../define-notification.types.js";
import type { PushTarget } from "../provider.types.js";
import { isChannelOn } from "../service/choices.js";
import type { StoredPushMessage } from "../service/push-message.js";
import { addressOf } from "../service/sync-target.js";
import { ended } from "./delivery-outcome.js";
import { DeliveryStore } from "./delivery-store.service.js";
import type { DeliveryStoreError } from "./statement.js";
import type { ClaimedDelivery, DeliveryChange, PushConnection } from "./delivery.types.js";
import { MAX_ATTEMPTS } from "./limits.js";

/** What the second look found: a push to send, or how the delivery ends without one. */
export type Checked =
  | {
      readonly kind: "send";
      readonly message: StoredPushMessage;
      readonly target: PushTarget<unknown> | undefined;
      /** Of the device's address, which a dead device is removed by. */
      readonly addressHash: string | undefined;
    }
  | { readonly kind: "end"; readonly change: DeliveryChange };

type Receiver = Pick<Extract<Checked, { kind: "send" }>, "target" | "addressHash">;

/**
 * Decides whether a claimed push still leaves, and for whom.
 * @param connection - The entry it goes through.
 * @param delivery - The claimed delivery.
 * @param now - The time it leaves.
 * @returns The receiver and the message, or the end of the delivery.
 */
export const checkPush = Effect.fn("NotificationsWorker.check")(function* (
  connection: PushConnection,
  delivery: ClaimedDelivery,
  now: Date,
) {
  if (delivery.expiresAt !== null && delivery.expiresAt <= now)
    return end("expired", "Its ttl passed before it could be sent.");
  // Each attempt that ends is counted when it ends, so more than the limit means that the process
  // died during the calls.
  if (delivery.attempts > MAX_ATTEMPTS)
    return end("failed", "The worker stopped during each call.");
  const message = messageOf(delivery);
  if (message === undefined) return end("failed", "Its stored message cannot be read.");

  const audience = audienceOf(delivery);
  if (audience !== undefined) {
    const broadcast: Checked = {
      kind: "send",
      message,
      target: audience,
      addressHash: undefined,
    };
    return broadcast;
  }
  const receiver = yield* receiverOf(connection, delivery);
  if (receiver === undefined) return end("skipped", "The device is no longer the user's.");
  const refused = yield* unwantedReason(delivery, message.notification);
  if (refused !== undefined) return end("skipped", refused);
  return { kind: "send", message, ...receiver } satisfies Checked as Checked;
});

/** Who the push is for; undefined when the device moved, was removed or suits the entry no more. */
function receiverOf(
  { entry, outbox }: PushConnection,
  { deviceId, userId }: ClaimedDelivery,
): Effect.Effect<Receiver | undefined, DeliveryStoreError, DeliveryStore> {
  const holdsDevices = entry?.behavior.targets === "user";
  if (deviceId === null) {
    const user: Receiver = { target: { kind: "user", userId }, addressHash: undefined };
    const nobody: Receiver = { target: undefined, addressHash: undefined };
    if (holdsDevices) return Effect.succeed(user);
    return Effect.succeed(outbox ? nobody : undefined);
  }
  if (entry === undefined || holdsDevices) return Effect.succeed(undefined);

  return Effect.gen(function* () {
    const store = yield* DeliveryStore;
    const device = yield* store.device(deviceId);
    if (device === null || device.userId !== userId || device.adapter !== entry.adapter)
      return undefined;
    if (!takesAddress(entry, device.addressKind)) return undefined;
    const { addressHash, platform } = device;
    return {
      target: { kind: "device" as const, platform, address: addressOf(device) },
      addressHash,
    };
  });
}

/** Why the user does not get the push any more; undefined when they do. */
const unwantedReason = Effect.fn("NotificationsWorker.unwanted")(function* (
  { itemId, userId }: ClaimedDelivery,
  name: string,
) {
  // During a deployment another version may have stored it. Its text is written, so it still leaves.
  const notification = descriptorsNamed("notification", name)[0]?.[1] as
    NotificationDescriptorAny | undefined;
  if (notification === undefined) return undefined;
  const store = yield* DeliveryStore;
  if (notification.preference !== "required") {
    const choice = yield* store.pushChoice(userId, name);
    if (!isChannelOn(notification, "push", choice)) return "The user turned its push off.";
  }

  const unless = notification.channels.push?.unless;
  if (unless === undefined || itemId === null) return undefined;
  const item = yield* store.item(itemId);
  if (item === null) return "Its notification was removed.";
  const fulfilled = unless === "read" ? item.readAt !== null : item.seenAt !== null;
  return fulfilled ? `The user had ${unless} the notification.` : undefined;
});

/** The audience of a broadcast, which no user's choice holds back; undefined for another push. */
function audienceOf({ target }: ClaimedDelivery): PushTarget<unknown> | undefined {
  const stored = target as Partial<PushTarget<unknown>> | null;
  return stored?.kind === "audience" ? (stored as PushTarget<unknown>) : undefined;
}

/** The stored message; undefined for a value no send wrote. */
function messageOf({ message }: ClaimedDelivery): StoredPushMessage | undefined {
  const stored = message as Partial<StoredPushMessage> | null;
  const readable =
    typeof stored?.title === "string" &&
    typeof stored.notification === "string" &&
    stored.data !== null &&
    typeof stored.data === "object";
  return readable ? (stored as StoredPushMessage) : undefined;
}

function end(state: "skipped" | "expired" | "failed", reason: string): Checked {
  return { kind: "end", change: ended(state, reason) };
}
