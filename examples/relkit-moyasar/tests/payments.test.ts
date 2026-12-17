/**
 * The moyasar service in the package's own project, against a local fake of Moyasar's API: a charge
 * is made once per order, a declined card is `moyasar.declined`, a webhook marks the payment paid once
 * and keeps its receipt, and a refund reaches the API. The test client runs no route middleware, so
 * `verifySignature` has its own test (`verify-signature.test.ts`).
 */
import { afterAll, expect, test } from "bun:test";
import { createTestApplication } from "@relkit/testing";
import config from "../relkit.config.js";
import { createPayment } from "../src/services/moyasar/functions/create-payment.function.js";
import { getPayment } from "../src/services/moyasar/functions/get-payment.function.js";
import { refund } from "../src/services/moyasar/functions/refund.function.js";
import { signedDelivery, startFakeMoyasar } from "./fake-moyasar.js";

const SECRET = "whsec_test";
const moyasar = startFakeMoyasar();
const testApp = await createTestApplication(config, {
  fakes: "all",
  env: {
    MOYASAR_SECRET_KEY: "sk_test_fake",
    MOYASAR_WEBHOOK_SECRET: SECRET,
    MOYASAR_API_URL: moyasar.url,
  },
});
afterAll(async () => {
  await testApp.close();
  await moyasar.stop();
});

/** Posts a signed webhook delivery through the package's own mount. */
async function deliver(id: string, type: string, paymentId: string) {
  const delivery = await signedDelivery(SECRET, { id, type, paymentId, amount: 1000 });
  return testApp.http.request("/moyasar/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-moyasar-signature": delivery.signature },
    body: delivery.body,
  });
}

test("a charge calls Moyasar once per order, with the key and the dev hook's customer", async () => {
  const first = await testApp.runtime.invoke(createPayment, {
    orderId: "o-1",
    amount: 1000,
    token: "tok_ok",
  });
  expect(first).toEqual({
    paymentId: "pay_1",
    status: "initiated",
    transactionUrl: "https://fake.moyasar.test/3ds/pay_1",
  });
  const again = await testApp.runtime.invoke(createPayment, {
    orderId: "o-1",
    amount: 1000,
    token: "tok_ok",
  });
  expect(again.paymentId).toBe("pay_1");
  const charges = moyasar.requests.filter((request) => request.path === "/v1/payments");
  expect(charges).toHaveLength(1);
  expect(charges[0]?.authorization).toBe(`Basic ${btoa("sk_test_fake:")}`);
  expect(charges[0]?.body).toMatchObject({
    amount: 1000,
    currency: "SAR",
    description: "Order o-1 for Dev",
    metadata: { order_id: "o-1", email: "o-1@example.com" },
  });
});

test("a declined card fails with moyasar.declined and the reason Moyasar gave", async () => {
  const failure = await testApp.runtime
    .invoke(createPayment, { orderId: "o-2", amount: 500, token: "tok_declined" })
    .catch((error: unknown) => error);
  expect(failure).toMatchObject({
    code: "moyasar.declined",
    data: { reason: "Insufficient funds" },
  });
  expect(await testApp.runtime.invoke(getPayment, { paymentId: "pay_2" })).toMatchObject({
    status: "failed",
  });
});

test("after a decline, the same order can be charged with another card", async () => {
  await testApp.runtime
    .invoke(createPayment, { orderId: "o-5", amount: 700, token: "tok_declined" })
    .catch((error: unknown) => error);
  const retry = await testApp.runtime.invoke(createPayment, {
    orderId: "o-5",
    amount: 700,
    token: "tok_ok",
  });
  expect(retry.status).toBe("initiated");
  const charges = moyasar.requests.filter(
    (request) => request.path === "/v1/payments" && request.body?.["amount"] === 700,
  );
  expect(charges).toHaveLength(2);
});

test("a webhook marks the payment paid once and keeps its receipt", async () => {
  const response = await deliver("evt_1", "payment_paid", "pay_1");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ handled: true });
  expect(await testApp.runtime.invoke(getPayment, { paymentId: "pay_1" })).toEqual({
    paymentId: "pay_1",
    orderId: "o-1",
    amount: 1000,
    currency: "SAR",
    status: "paid",
  });
  const receipt = await testApp.fakes.createBucket("provider.bucket.default").read("o-1.json");
  expect(JSON.parse(new TextDecoder().decode(receipt))).toEqual({
    paymentId: "pay_1",
    orderId: "o-1",
    amount: 1000,
    currency: "SAR",
  });
  const redelivered = await deliver("evt_1", "payment_paid", "pay_1");
  expect(await redelivered.json()).toEqual({ handled: false });
});

test("a payment_failed webhook marks the payment failed", async () => {
  const response = await deliver("evt_2", "payment_failed", "pay_2");
  expect(await response.json()).toEqual({ handled: true });
  expect(await testApp.runtime.invoke(getPayment, { paymentId: "pay_2" })).toMatchObject({
    status: "failed",
  });
});

test("a refund posts to the payment's refund endpoint", async () => {
  expect(await testApp.runtime.invoke(refund, { paymentId: "pay_1", amount: 400 })).toEqual({
    paymentId: "pay_1",
    status: "refunded",
  });
  expect(moyasar.requests.at(-1)).toMatchObject({
    path: "/v1/payments/pay_1/refund",
    body: { amount: 400 },
  });
  expect(await testApp.runtime.invoke(getPayment, { paymentId: "pay_1" })).toMatchObject({
    status: "refunded",
  });
});
