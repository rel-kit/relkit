import { expect, test } from "bun:test";
import {
  deliveryDevice,
  deliveryKind,
  deliveryReceiver,
  deliverySubject,
  deliveryTone,
  hasEnded,
} from "./notification-delivery-model";
import type { InspectorNotificationDelivery } from "./notification.types";

const sent: InspectorNotificationDelivery = {
  id: "d1",
  kind: "push",
  state: "sent",
  attempts: 1,
  lastError: null,
  notification: "orders.shipped",
  itemId: "n1",
  entry: "default",
  userId: "user_1",
  to: null,
  group: null,
  device: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  nextAt: null,
  finishedAt: "2026-01-01T00:00:01.000Z",
};
const waiting = { ...sent, state: "pending", userId: null } as const;

test("a push is told apart by who it goes to", () => {
  const group = { ...waiting, to: { group: "depot" } };
  const audience = { ...waiting, to: { provider: { topic: "news" } } };
  expect([sent, group, audience].map(deliveryKind)).toEqual(["push", "group push", "broadcast"]);
  expect([sent, group, audience].map(deliveryReceiver)).toEqual([
    "user_1",
    "group depot",
    "provider audience",
  ]);
});

test("a call that has ended has no receiver and says nothing is missing", () => {
  const ended = { ...waiting, state: "sent" } as const;
  expect(hasEnded(ended)).toBe(true);
  expect(hasEnded(waiting)).toBe(false);
  expect(deliveryKind(ended)).toBe("broadcast or group");
  expect(deliveryReceiver(ended)).toBeUndefined();
  expect(deliverySubject({ ...ended, kind: "join" })).toBe("Join a group");
});

test("a call about a group or a user says what it asks", () => {
  expect(deliverySubject({ ...waiting, kind: "leave", group: "depot" })).toBe("Leave depot");
  expect(deliverySubject({ ...sent, kind: "forget", notification: null })).toBe("Forget the user");
  expect(deliverySubject({ ...sent, kind: "cancel", notification: null })).toBe("Stop a push");
  expect(deliverySubject({ ...sent, notification: null })).toBe("A notification that was removed");
});

test("a failure and an expiry have a colour of their own", () => {
  expect(deliveryTone({ ...sent, state: "failed" })).toBe("danger");
  expect(deliveryTone({ ...sent, state: "expired" })).toBe("warning");
  expect(deliveryTone(waiting)).toBe("live");
});

test("a device names its adapter, and one that is gone says so", () => {
  const device = { adapter: "fcm", platform: "web", lastSeenAt: sent.createdAt } as const;
  const text = (lastSeenAt: string | null) =>
    deliveryDevice({ device: { ...device, lastSeenAt } }, () => "today");
  expect(text(device.lastSeenAt)).toBe("web through fcm, last seen today");
  expect(text(null)).toBe("web through fcm, removed since");
  expect(deliveryDevice(sent, String)).toBeUndefined();
});
