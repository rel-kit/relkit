/** Ships an order and follows its notification: the inbox at once, the push a minute later. */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { resolve } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import {
  createTestAgentStateProvider,
  createTestBucketFake,
  createTestCacheFake,
  createTestRealtimeProvider,
} from "@relkit/testing";
import { createTestApplication } from "@relkit/testing/better-auth";
import config from "../relkit.config.js";

const stateRoot = await mkdtemp(resolve(tmpdir(), "relkit-commerce-notifications-"));
const { runtime, http, clock, notifications, close } = await createTestApplication(config, {
  projectRoot: resolve(import.meta.dir, ".."),
  env: {
    DATABASE_PATH: resolve(stateRoot, "commerce.sqlite"),
    // The payments import needs its secrets; these tests never charge or receive a webhook.
    MOYASAR_SECRET_KEY: "sk_test",
    MOYASAR_WEBHOOK_SECRET: "whsec_test",
  },
  bindingValues: { INNGEST_BASE_URL: "http://127.0.0.1:8288" },
  replace: {
    storage: {
      assets: createTestBucketFake({ bucketId: "assets" }),
      receipts: createTestBucketFake({ bucketId: "receipts" }),
    },
    cache: {
      requests: createTestCacheFake({ cacheId: "requests" }),
      timeline: createTestCacheFake({ cacheId: "timeline" }),
      default: createTestRealtimeProvider(resolve(stateRoot, "realtime")),
      agents: createTestAgentStateProvider(resolve(stateRoot, "agent-state")),
    },
  },
  // Ada is signed in for every request.
  context: { auth: { getSession: async () => ({ user: { id: "ada" } }) } },
});

/** Stores an account as a sign-up would. */
const addAccount = defineFunction({
  id: "tests.addAccount",
  input: z.object({ id: z.string(), emailVerified: z.boolean() }),
  output: z.void(),
  handler: async ({ id, emailVerified }, context) => {
    const now = new Date();
    const email = `${id}@example.com`;
    await context.database.authUsers.insert({
      data: { id, name: id, email, emailVerified, createdAt: now, updatedAt: now },
    });
  },
});

/** Places a paid order for a customer and ships it. */
async function shipOrderFor(customer: string) {
  const order = { email: `${customer}@example.com`, totalCents: 2_500, status: "paid" };
  const placed = await http.post("/stores/north/orders", { json: order });
  const { orderId } = (await placed.json()) as { orderId: number };
  const ship = () =>
    http.post(`/stores/north/orders/${orderId}/ship`, { json: { carrier: "DHL" } });
  return { orderId, shipped: await ship(), ship };
}

beforeAll(async () => {
  await runtime.invoke(addAccount, { id: "ada", emailVerified: true });
  await runtime.invoke(addAccount, { id: "bo", emailVerified: false });
  await http.post("/notifications/devices", {
    json: {
      installationId: "0b5f7c1e-6a0f-4c39-9a55-3f0c1f0a7a10",
      adapter: "fcm",
      platform: "web",
      address: { kind: "token", token: "tok_ada" },
    },
  });
});
afterAll(async () => {
  await close();
  await rm(stateRoot, { recursive: true, force: true });
});

test("a shipped order is in the inbox at once and pushed a minute later", async () => {
  const { orderId, shipped } = await shipOrderFor("ada");
  expect(await shipped.json()).toEqual({ notified: true });
  const message = {
    notification: "orders.orderShipped",
    body: `Order ${orderId} left with DHL.`,
    url: `/orders/${orderId}`,
  };
  expect(await notifications.inbox("ada")).toMatchObject([{ ...message, readAt: null }]);
  await notifications.deliver();
  expect(await notifications.sent()).toEqual([]);

  await clock.advance(60_000);
  await notifications.deliver();
  expect(await notifications.sent()).toMatchObject([{ ...message, userId: "ada" }]);

  await http.post("/notifications/read", { json: { all: true } });
  expect(await (await http.get("/notifications/summary")).json()).toMatchObject({ unread: 0 });
});

test("a customer who saw it in the inbox gets no push", async () => {
  const before = await notifications.sent();
  await shipOrderFor("ada");
  await http.post("/notifications/seen");
  await clock.advance(60_000);
  await notifications.deliver();
  expect(await notifications.sent()).toEqual(before);
});

test("an unverified address is told nothing, and an order ships once", async () => {
  const { shipped, ship } = await shipOrderFor("bo");
  expect(await shipped.json()).toEqual({ notified: false });
  expect(await notifications.inbox("bo")).toEqual([]);
  expect((await ship()).status).toBe(404);
});
