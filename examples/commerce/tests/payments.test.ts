/**
 * Checkout through the imported payments service against a local stand-in for Moyasar: the order is
 * charged with the customer its checkout recorded, a declined card is `payments.declined`, and the
 * paid webhook is handled once. Nothing
 * reaches the network. The test application runs no event consumers, so `orders.markPaid` is proven
 * on a running server instead.
 */
import { afterAll, expect, test } from "bun:test";
import { resolve } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import {
  createTestAgentStateProvider,
  createTestBucketFake,
  createTestCacheFake,
  createTestRealtimeProvider,
} from "@relkit/testing";
import { createTestApplication } from "@relkit/testing/better-auth";
import config from "../relkit.config.js";
import { checkout } from "../src/services/orders/functions/checkout.function.js";

const charges: Record<string, unknown>[] = [];
// Answers a charge as Moyasar does before the customer finishes 3-D Secure, and declines a token
// that starts with `tok_declined`.
const moyasar = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: async (request) => {
    const body = (await request.json()) as Record<string, unknown>;
    charges.push(body);
    const declined = JSON.stringify(body["source"]).includes("tok_declined");
    return Response.json({
      id: `pay_${charges.length}`,
      status: declined ? "failed" : "initiated",
      amount: body["amount"],
      currency: body["currency"],
      source: declined
        ? { message: "Insufficient funds" }
        : { transaction_url: `https://moyasar.test/3ds/pay_${charges.length}` },
    });
  },
});
const requests = createTestCacheFake({ cacheId: "requests" });
const stateRoot = await mkdtemp(resolve(tmpdir(), "relkit-commerce-payments-"));
const application = await createTestApplication(config, {
  projectRoot: resolve(import.meta.dir, ".."),
  env: {
    DATABASE_PATH: resolve(stateRoot, "commerce.sqlite"),
    MOYASAR_API_URL: `http://127.0.0.1:${moyasar.port}`,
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
      requests,
      timeline: createTestCacheFake({ cacheId: "timeline" }),
      default: createTestRealtimeProvider(resolve(stateRoot, "realtime")),
      agents: createTestAgentStateProvider(resolve(stateRoot, "agent-state")),
    },
  },
});

afterAll(async () => {
  await application.close();
  await moyasar.stop(true);
  await rm(stateRoot, { recursive: true, force: true });
});

test("checkout charges the order and the paid webhook is handled once", async () => {
  const order = await application.runtime.invoke(checkout, {
    orderId: "ord_77",
    sku: "book",
    quantity: 2,
    customerEmail: "ada@example.com",
    paymentToken: "tok_visa",
  });
  expect(order).toMatchObject({ orderId: "ord_77", paymentId: "pay_1" });
  // The getCustomer hook read the customer the checkout recorded.
  expect(charges[0]).toMatchObject({
    amount: order.totalCents,
    metadata: { order_id: "ord_77", email: "ada@example.com" },
  });

  const delivery = await application.http.post("/payments/webhook", {
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id: "evt_1",
      type: "payment_paid",
      data: { id: "pay_1", status: "paid", amount: order.totalCents },
    }),
  });
  expect(await delivery.json()).toEqual({ handled: true });
  // Still pending here: the paid event reaches orders.markPaid only on a running server.
  expect(checkoutOf("ord_77")).toMatchObject({ email: "ada@example.com", status: "pending" });
});

test("a declined card fails the checkout with payments.declined", async () => {
  const failure = await application.runtime
    .invoke(checkout, {
      orderId: "ord_78",
      sku: "book",
      quantity: 1,
      customerEmail: "bo@example.com",
      paymentToken: "tok_declined",
    })
    .catch((error: unknown) => error);
  expect(failure).toMatchObject({
    code: "payments.declined",
    data: { reason: "Insufficient funds" },
  });
});

/**
 * Reads an order's checkout from the requests cache.
 * @param orderId - The order.
 * @returns The stored checkout, or undefined.
 */
function checkoutOf(orderId: string): unknown {
  const key = JSON.stringify({ cacheId: "requests", key: orderId, schemaVersion: 1 });
  return requests.snapshot().records.find((record) => record.key === key)?.value;
}
