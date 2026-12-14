/** Invokes the tutorial pricing member directly to verify its ten-item discount independently of HTTP. */
import { expect, test } from "bun:test";
import { invokeFunction } from "@relkit/testing";
import { priceOrder } from "@app/services/orders/functions/price-order.function.js";

test("priceOrder is available without the HTTP route", async () => {
  expect(await invokeFunction(priceOrder, { quantity: 10 })).toEqual({ totalCents: 900 });
});
