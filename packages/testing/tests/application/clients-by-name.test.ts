/**
 * `invokeFunction` takes the clients of a list-form function by kind, service and name, and the
 * clients of a map-form function by their local keys (design D16).
 */
import { expect, test } from "bun:test";
import { defineCache } from "relkit/cache";
import { defineFunction } from "relkit/functions";
import { bindDescriptorIdentity } from "relkit/host";
import { s } from "relkit/schema";
import { invokeFunction } from "../../src/invoke-function.js";

const prices = bindDescriptorIdentity(
  defineCache({ id: "orders.prices", key: s.string(), value: s.number() }),
  "orders.prices",
);
const priceOrder = defineFunction({
  id: "orders.priceOrder",
  input: s.object({ quantity: s.number() }),
  output: s.object({ totalCents: s.number() }),
  handler: ({ quantity }) => ({ totalCents: quantity * 100 }),
});
// Stands in for the generated `Relkit.Names` entries of the cache and the function.
declare global {
  namespace Relkit {
    namespace Names {
      interface Caches {
        readonly "orders.prices": typeof prices;
      }
      interface Functions {
        readonly "orders.priceOrder": typeof priceOrder;
      }
    }
  }
}

const fake = { get: async (sku: string) => (sku === "tea" ? 7 : undefined) };

test("a list-form function reads the fake at its kind, service and name", async () => {
  const getPrice = defineFunction({
    id: "orders.get-price",
    input: s.string(),
    output: s.number(),
    dependencies: { cache: ["orders.prices"] },
    handler: async (sku, context) => (await context.cache.orders.prices.get(sku)) ?? 0,
  });
  await expect(
    invokeFunction(getPrice, "tea", { clients: { cache: { orders: { prices: fake } } } }),
  ).resolves.toBe(7);
});

test("a map-form function takes its clients by local key as before", async () => {
  const getPrice = defineFunction({
    id: "orders.get-price-map",
    input: s.string(),
    output: s.number(),
    dependencies: { cache: { prices } },
    handler: async (sku, context) => (await context.cache.prices.get(sku)) ?? 0,
  });
  await expect(
    invokeFunction(getPrice, "tea", { clients: { cache: { prices: fake } } }),
  ).resolves.toBe(7);
});

test("a declared client the test did not pass fails, naming it", async () => {
  const getPrice = defineFunction({
    id: "orders.get-price-missing",
    input: s.string(),
    output: s.number(),
    dependencies: { cache: ["orders.prices"] },
    handler: async (sku, context) => (await context.cache.orders.prices.get(sku)) ?? 0,
  });
  const failure = await invokeFunction(getPrice, "tea", { clients: { cache: {} } }).catch(
    (error: unknown) => error,
  );
  expect(failure).toMatchObject({ code: "RELKIT_DEPENDENCY_NOT_CONFIGURED" });
  expect((failure as Error).message).toContain("cache.orders.prices");
});

test("a list-form function called without clients fails, naming the missing client", async () => {
  const createOrder = defineFunction({
    id: "orders.create-order-missing",
    input: s.number(),
    output: s.number(),
    dependencies: { functions: ["orders.priceOrder"] },
    handler: async (quantity, context) =>
      (await context.functions.orders.priceOrder({ quantity })).totalCents,
  });
  const failure = await invokeFunction(createOrder, 3).catch((error: unknown) => error);
  expect(failure).toMatchObject({ code: "RELKIT_DEPENDENCY_NOT_CONFIGURED" });
  expect((failure as Error).message).toContain("functions.orders.priceOrder");
  expect((failure as Error).message).toContain("clients");
});
