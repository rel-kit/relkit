/**
 * A call other than a push on its way out (Labs, design D23 and D26). The tables say what a provider
 * should have, and they are read right before the call. Two calls about one member never run at once,
 * so the one that is made last has read the tables last.
 */
import { Clock, Effect } from "effect";
import type { PushChange } from "../provider.types.js";
import {
  pushMemberOf,
  syncTargetOf,
  type CancelTarget,
  type MemberTarget,
  type StoredMember,
  type SyncTarget,
} from "../service/sync-target.js";
import { reachesDevice } from "../service/synced-entries.js";
import { DeliveryStore } from "./delivery-store.service.js";
import { ended } from "./delivery-outcome.js";
import type { ClaimedDelivery, PreparedDelivery, PushConnection } from "./delivery.types.js";
import { MAX_ATTEMPTS } from "./limits.js";
import { expandedCalls } from "./sync-expansion.js";
import { takeTurn, waitFor } from "./sync-turn.js";

/**
 * Prepares a `join`, a `leave`, a `forget` or a `cancel`.
 * @param connection - The entry it goes through.
 * @param delivery - The claimed delivery.
 * @returns The call, the calls that take its place, or its end without one.
 */
export const prepareSync = Effect.fn("NotificationsWorker.prepareSync")(function* (
  connection: PushConnection,
  delivery: ClaimedDelivery,
) {
  if (connection.outbox) return end("skipped", "relkit dev changes nothing at a provider.");
  if (delivery.attempts > MAX_ATTEMPTS)
    return end("failed", "The worker stopped during each call.");
  const target = syncTargetOf(delivery.target);
  if (target === undefined) return end("failed", "Its stored target cannot be read.");
  if (!isAbleTo(connection, target))
    return end("skipped", "The adapter of the entry does not make this call.");

  switch (target.step) {
    case "user":
    case "device":
      return yield* expandedCalls(connection, delivery, target);
    case "member":
      return yield* prepareMember(connection, delivery, target);
    case "forget":
      return yield* prepareForget(connection, delivery, target.userId);
    case "cancel":
      return yield* prepareCancel(connection, delivery, target);
  }
});

/** Whether the entry's adapter still declares the call: the row may be older than the server. */
function isAbleTo({ entry }: PushConnection, { step }: SyncTarget): boolean {
  if (step === "forget") return entry?.behavior.forget === true;
  if (step === "cancel") return entry?.behavior.cancel === true;
  return entry?.behavior.groups === true;
}

const prepareMember = Effect.fn("NotificationsWorker.prepareMember")(function* (
  connection: PushConnection,
  delivery: ClaimedDelivery,
  { group, member }: MemberTarget,
) {
  const isAboutMember = (other: ClaimedDelivery["target"]) => {
    const target = syncTargetOf(other);
    if (target?.step === "forget") return member.kind === "user" && member.userId === target.userId;
    return target?.step === "member" && target.group === group && isSame(target.member, member);
  };
  const waiting = yield* takeTurn(delivery, isAboutMember);
  if (waiting !== undefined) return waiting;

  const { belongs, deviceId } = yield* placeOf(connection, group, member);
  if (delivery.kind === "join" && !belongs) return end("skipped", "It is no longer in the group.");
  if (delivery.kind === "leave" && belongs) return end("skipped", "It is in the group again.");

  const kind = delivery.kind === "join" ? ("join" as const) : ("leave" as const);
  const change: PushChange = { kind, group, member: pushMemberOf(member) };
  return callOf({
    make: (context) => connection.sync(change, context),
    privateValues: [delivery.userId, ...privateValuesOf(member)],
    group,
    ...(member.kind === "device" && kind === "join" && deviceId !== undefined
      ? { device: { id: deviceId, addressHash: member.addressHash } }
      : {}),
  });
});

/** Whether the tables have the member in the group now, and the device that has its address. */
const placeOf = Effect.fn("NotificationsWorker.placeOf")(function* (
  { entry }: PushConnection,
  group: string,
  member: StoredMember,
) {
  const store = yield* DeliveryStore;
  if (member.kind === "user")
    return { belongs: yield* store.isMember(member.userId, group), deviceId: undefined };
  const device = yield* store.deviceAt(member.addressHash);
  if (device === null || entry === undefined || !reachesDevice(entry, device))
    return { belongs: false, deviceId: undefined };
  return { belongs: yield* store.isMember(device.userId, group), deviceId: device.id };
});

const prepareForget = Effect.fn("NotificationsWorker.prepareForget")(function* (
  connection: PushConnection,
  delivery: ClaimedDelivery,
  userId: string,
) {
  const isAboutUser = (other: ClaimedDelivery["target"]) => {
    const target = syncTargetOf(other);
    return (
      target?.step === "member" && target.member.kind === "user" && target.member.userId === userId
    );
  };
  const waiting = yield* takeTurn(delivery, isAboutUser);
  if (waiting !== undefined) return waiting;

  return callOf({
    make: (context) => connection.sync({ kind: "forget", userId }, context),
    privateValues: [userId],
  });
});

const prepareCancel = Effect.fn("NotificationsWorker.prepareCancel")(function* (
  connection: PushConnection,
  delivery: ClaimedDelivery,
  { deliveryId, providerId }: CancelTarget,
) {
  const store = yield* DeliveryStore;
  const now = new Date(yield* Clock.currentTimeMillis);
  const push = providerId === null ? yield* store.delivery(deliveryId) : null;
  // The push was leaving when it was cancelled; its call still runs while it holds the lease.
  if (push !== null && push.leaseUntil !== null && push.leaseUntil > now)
    return yield* waitFor(delivery);
  const id = providerId ?? push?.providerId ?? undefined;
  if (id === undefined) return end("skipped", "The provider never had the message.");

  return callOf({
    make: (context) => connection.cancel(id, context),
    privateValues: [delivery.userId],
  });
});

function isSame(one: StoredMember, other: StoredMember): boolean {
  if (one.kind === "user") return other.kind === "user" && one.userId === other.userId;
  return other.kind === "device" && one.addressHash === other.addressHash;
}

function privateValuesOf(member: StoredMember): readonly string[] {
  if (member.kind === "user") return [member.userId];
  const { address } = member;
  return [address.kind === "token" ? address.token : address.fid];
}

function callOf(call: Extract<PreparedDelivery, { kind: "call" }>["call"]): PreparedDelivery {
  return { kind: "call", call };
}

function end(state: "skipped" | "failed", reason: string): PreparedDelivery {
  return { kind: "end", change: ended(state, reason) };
}
