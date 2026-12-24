/** The local outbox of pushes holds what a device would show, never an address, and stays bounded. */
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import {
  createLocalPushOutbox,
  OUTBOX_LIMIT,
  type LocalPushOutbox,
} from "../../src/providers-local/index.js";

const TOKEN = "token-of-the-phone";
const CREATED = "2027-01-01T09:00:00.000Z";
const device = {
  kind: "device" as const,
  platform: "ios" as const,
  address: { kind: "token" as const, token: TOKEN },
};
const push = (id: string) => ({
  message: {
    id,
    notification: "orders.shipped",
    title: "Shipped",
    body: "On its way",
    data: { orderId: "1" },
    url: "/orders/1",
    ttlSeconds: 60,
    urgency: "active" as const,
  },
  target: device,
  userId: "ada",
  deviceId: "device-1",
});

let root: string;
const open = (): LocalPushOutbox => createLocalPushOutbox({ root, now: () => new Date(CREATED) });
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "relkit-push-outbox-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

test("a push is kept over a restart, with its device and without the address", async () => {
  await open().store(push("one"), "default");
  expect(await open().sent()).toEqual([
    {
      id: "one",
      notification: "orders.shipped",
      entry: "default",
      userId: "ada",
      device: { id: "device-1", platform: "ios" },
      audience: null,
      noDevice: false,
      title: "Shipped",
      body: "On its way",
      data: { orderId: "1" },
      url: "/orders/1",
      ttlSeconds: 60,
      urgency: "active",
      createdAt: CREATED,
    },
  ]);
  expect(await readFile(join(root, "outbox.json"), "utf8")).not.toContain(TOKEN);
});

test("a push nobody has a device for is marked, and one for a user is not", async () => {
  const outbox = open();
  await outbox.store({ ...push("nobody"), target: undefined, deviceId: null }, undefined);
  const target = { kind: "user" as const, userId: "ada" };
  await outbox.store({ ...push("user"), target, deviceId: null }, "users");
  expect(await outbox.sent()).toMatchObject([
    { id: "nobody", entry: null, device: null, noDevice: true },
    { id: "user", entry: "users", device: null, noDevice: false },
  ]);
});

test("a push stored twice is one, the newest 200 stay, and clear removes them", async () => {
  const outbox = createLocalPushOutbox();
  for (let index = 0; index <= OUTBOX_LIMIT; index += 1)
    await outbox.store(push(`${index}`), "default");
  await outbox.store(push(`${OUTBOX_LIMIT}`), "default");
  const stored = await outbox.sent();
  expect(stored).toHaveLength(OUTBOX_LIMIT);
  expect(stored[0]?.id).toBe("1");
  await outbox.clear();
  expect(await outbox.sent()).toEqual([]);
});

test("a broadcast is kept with its audience, and names no user", async () => {
  const audience = { group: "depot" };
  const { message } = push("two");
  await open().store(
    { message, target: { kind: "audience", audience }, userId: "", deviceId: null },
    "default",
  );
  expect(await open().sent()).toMatchObject([
    { id: "two", userId: null, audience, device: null, noDevice: false },
  ]);
});
