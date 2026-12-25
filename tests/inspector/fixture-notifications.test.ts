import { expect, test } from "bun:test";
import {
  createInspectorFixture,
  FIXTURE_GENERATION_ID,
  FIXTURE_GRAPH_HASH,
} from "./fixture-backend.ts";

const headers = {
  "x-relkit-api-version": "1",
  "x-relkit-api-protocol": "relkit.inspector",
  "content-type": "application/json",
};

function calls() {
  const { app } = createInspectorFixture();
  const request = async (path: string, init: RequestInit = {}) => {
    const response = await app.request(`http://fixture${path}`, { headers, ...init });
    return { status: response.status, body: (await response.json()) as Record<string, any> };
  };
  return {
    get: (path: string) => request(`/_relkit/v1${path}`),
    mode: (mode: string) =>
      request("/__fixture__/notifications/mode", {
        method: "POST",
        body: JSON.stringify({ mode }),
      }),
    worker: () => request("/__fixture__/notifications/worker", { method: "POST" }),
    post: (path: string, body: object) =>
      request(`/_relkit/v1/actions${path}`, {
        method: "POST",
        headers: { ...headers, "idempotency-key": crypto.randomUUID() },
        body: JSON.stringify({
          generationId: FIXTURE_GENERATION_ID,
          graphHash: FIXTURE_GRAPH_HASH,
          idempotencyKey: crypto.randomUUID(),
          ...body,
        }),
      }),
  };
}

test("only a notification's own read has the input field named body", async () => {
  const { get } = calls();
  const listed = (await get("/notifications")).body.items;
  expect(listed.map((item: any) => item.id)).toEqual([
    "orders.orderShipped",
    "orders.newCollection",
    "orders.refunded",
  ]);
  expect(listed[0].input.properties).not.toHaveProperty("body");
  const { notification } = (await get("/runtime/notifications/orders.orderShipped")).body;
  expect(notification.input.properties).toHaveProperty("body");
  expect(notification.examples[0].input.body).toBe("DHL brings it today.");
});

test("a preview, a refused input and the outbox and deliveries of a test send", async () => {
  const { get, post, worker } = calls();
  const path = "/notifications/orders.orderShipped";
  const preview = await post(`${path}/preview`, { input: { orderId: "ord_1", body: "Hi" } });
  expect(preview.body.preview.inbox).toMatchObject({ title: "Order ord_1 is on its way" });
  const refused = await post(`${path}/preview`, { input: { orderId: "1", body: "Hi" } });
  expect(refused).toMatchObject({
    status: 409,
    body: { cause: { code: "validation", issues: [{ path: ["orderId"], code: "too_small" }] } },
  });

  const input = { orderId: "ord_1", body: "Hi" };
  const sent = await post(`${path}/send`, { input, userId: "user_new", confirmed: true });
  expect(sent.body.sent).toMatchObject({ inbox: "stored", push: "noDevice" });
  const last = async () => (await get("/runtime/notifications/outbox")).body.outbox.pushes.at(-1);
  expect((await last()).userId).not.toBe("user_new");
  await worker();
  expect(await last()).toMatchObject({ userId: "user_new", noDevice: true });
  const { deliveries } = (await get("/runtime/notifications/deliveries?limit=1")).body;
  expect(deliveries.deliveries).toMatchObject([
    { userId: "user_new", kind: "push", state: "pending" },
  ]);
});

test("an application without the service says so on every read", async () => {
  const { get, mode } = calls();
  await mode("noService");
  const { outbox } = (await get("/runtime/notifications/outbox")).body;
  expect(outbox).toMatchObject({ available: false, pushes: [] });
  expect((await get("/runtime/notifications/orders.orderShipped")).status).toBe(501);
  await mode("none");
  expect((await get("/notifications")).body.items).toEqual([]);
});
