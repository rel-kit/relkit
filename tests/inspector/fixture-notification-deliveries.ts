/** Calls to a push provider in the commerce Inspector fixture: one of each kind and outcome. */
import type { InspectorNotificationDelivery } from "../../packages/relkit/src/inspector-api/index.ts";

/** A time of the fixture, in minutes before it began; `orderShipped` waits 2 minutes to push. */
const ago = (minutes: number) => new Date(Date.UTC(2026, 0, 1) - minutes * 60_000).toISOString();
const device = { adapter: "fcm", platform: "web", lastSeenAt: ago(60) } as const;

/** A sent push to `user_1`, with the fields a test changes. */
export function fixtureDelivery(
  id: string,
  change: Partial<InspectorNotificationDelivery> = {},
): InspectorNotificationDelivery {
  return {
    id,
    kind: "push",
    state: "sent",
    attempts: 1,
    lastError: null,
    notification: "orders.orderShipped",
    itemId: `ntf_${id}`,
    entry: "default",
    userId: "user_1",
    to: null,
    group: null,
    device,
    createdAt: ago(10),
    nextAt: null,
    finishedAt: ago(8),
    ...change,
  };
}

const waiting = { state: "pending", finishedAt: null } as const;
const aboutUser = { notification: null, itemId: null } as const;

/** A push a test send queued: it waits its 2 minutes, for a user whose device is not named yet. */
export const queuedDelivery = (
  id: string,
  { userId, itemId }: { readonly userId: string; readonly itemId: string },
): InspectorNotificationDelivery =>
  fixtureDelivery(id, {
    ...waiting,
    userId,
    itemId,
    attempts: 0,
    device: null,
    createdAt: ago(0),
    nextAt: ago(-2),
  });

/** The newest first, as the bridge gives them. */
export const deliveryRows = (): InspectorNotificationDelivery[] => [
  fixtureDelivery("dlv_group", {
    ...waiting,
    attempts: 0,
    notification: "orders.newCollection",
    userId: null,
    to: { group: "depot-cairo" },
    device: null,
    createdAt: ago(1),
    nextAt: ago(0),
  }),
  fixtureDelivery("dlv_join", {
    ...aboutUser,
    ...waiting,
    kind: "join",
    group: "depot-cairo",
    lastError: "429 QUOTA_EXCEEDED: too many topics at once.",
    createdAt: ago(2),
    nextAt: ago(-1),
  }),
  fixtureDelivery("dlv_push"),
  fixtureDelivery("dlv_skipped", {
    state: "skipped",
    userId: "user_2",
    device: null,
    lastError: "The user turned its push off.",
  }),
  fixtureDelivery("dlv_failed", {
    state: "failed",
    attempts: 6,
    userId: "user_3",
    lastError: "503 UNAVAILABLE: the provider did not take the message.",
    createdAt: ago(30),
    finishedAt: ago(20),
  }),
  fixtureDelivery("dlv_broadcast", {
    ...ended(40),
    notification: "orders.newCollection",
    userId: null,
    device: null,
  }),
  fixtureDelivery("dlv_joined", { ...aboutUser, ...ended(50), kind: "join", device: null }),
  fixtureDelivery("dlv_leave", {
    ...aboutUser,
    ...ended(51),
    kind: "leave",
    state: "skipped",
    device: null,
    lastError: "It is in the group again.",
  }),
  // The server deletes this row once it is sent or skipped, so only a failed one stays.
  fixtureDelivery("dlv_forget", {
    ...aboutUser,
    kind: "forget",
    state: "failed",
    attempts: 6,
    device: null,
    lastError: "500 INTERNAL: the provider did not forget the user.",
    createdAt: ago(52),
    finishedAt: ago(45),
  }),
  // The item of a cancelled notification is gone, so neither row can name it.
  fixtureDelivery("dlv_cancel", { ...aboutUser, ...ended(53), kind: "cancel", device: null }),
  fixtureDelivery("dlv_cancelled", {
    ...ended(55),
    notification: null,
    state: "cancelled",
    attempts: 0,
    device: null,
  }),
];

/** A call made at once, so it ended in the minute it was asked for. */
function ended(minutes: number) {
  return { createdAt: ago(minutes), finishedAt: ago(minutes) };
}

/** More calls than the page reads at first. */
export const manyDeliveries = (): InspectorNotificationDelivery[] =>
  Array.from({ length: 120 }, (_, index) =>
    fixtureDelivery(`dlv_many_${120 - index}`, { userId: `user_${120 - index}` }),
  );
