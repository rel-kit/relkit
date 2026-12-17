/**
 * `verifySignature` on a request: it lets through a body whose `x-moyasar-signature` is the
 * HMAC-SHA256 of its exact bytes, and refuses a missing, wrong or stale signature with 401, before
 * the route runs. The route still reads the body after the middleware has read its bytes.
 */
import { expect, test } from "bun:test";
import { Hono } from "hono";
import { verifySignature } from "../src/services/moyasar/middleware/verify-signature.middleware.js";
import { signedDelivery } from "./fake-moyasar.js";

const SECRET = "whsec_test";

/** A server that runs the middleware, then echoes the JSON body the route reads. */
const app = new Hono().post(
  "/moyasar/webhook",
  (context, next) =>
    verifySignature.handler(context, next, { env: { MOYASAR_WEBHOOK_SECRET: SECRET } }),
  async (context) => context.json({ received: await context.req.json() }),
);

/** Posts a body with a signature header, when one is given. */
const post = (body: string, signature?: string) =>
  app.request("/moyasar/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(signature === undefined ? {} : { "x-moyasar-signature": signature }),
    },
    body,
  });

test("a body signed with the secret reaches the route, which can still read it", async () => {
  const delivery = await signedDelivery(SECRET, {
    id: "evt_1",
    type: "payment_paid",
    paymentId: "pay_1",
    amount: 1000,
  });
  const response = await post(delivery.body, delivery.signature);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ received: JSON.parse(delivery.body) });
});

test("a missing, wrong or other body's signature is refused with 401", async () => {
  const delivery = await signedDelivery(SECRET, {
    id: "evt_1",
    type: "payment_paid",
    paymentId: "pay_1",
    amount: 1000,
  });
  const other = await signedDelivery("another secret", {
    id: "evt_1",
    type: "payment_paid",
    paymentId: "pay_1",
    amount: 1000,
  });
  const changed = delivery.body.replace("1000", "1");
  for (const response of [
    await post(delivery.body),
    await post(delivery.body, other.signature),
    await post(changed, delivery.signature),
  ]) {
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "signature" });
  }
});
