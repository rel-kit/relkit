/** Runs getPrice with a fake cache, passed by kind, service and name. */
import { expect, test } from "bun:test";
import { invokeFunction } from "@relkit/testing";
import { getPrice } from "../orders/functions/get-price.function.js";

test("reads the price from the cache", async () => {
  // #region clients
  const prices = { get: async ({ sku }: { sku: string }) => (sku === "tea" ? 700 : undefined) };
  const price = await invokeFunction(
    getPrice,
    { sku: "tea" },
    { clients: { cache: { orders: { prices } } } },
  );
  // #endregion clients
  expect(price).toBe(700);
});
