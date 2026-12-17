/**
 * A function with `timeoutMs` reads its cache under the test clock, which starts at 0: the cache
 * still gets the time the invocation has left, not a deadline long past on the wall clock.
 */
import { expect, test } from "bun:test";
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import { createTestCacheFake } from "../../src/index.ts";
import { createTestRuntime } from "../fixtures/owned-compatibility.ts";

const priced = defineFunction({
  id: "orders.priced",
  input: s.object({ sku: s.string() }),
  output: s.number(),
  timeoutMs: 10_000,
  dependencies: { cache: ["orders.prices"] },
  handler: async ({ sku }, context) => context.cache.orders.prices.getOrSet(sku, async () => 1_000),
});

test("a function with a timeout reads its cache on the test clock", async () => {
  const cache = createTestCacheFake({ cacheId: "orders.prices" });
  try {
    const runtime = createTestRuntime();
    const clients = { cache: { orders: { prices: cache.provider } } };
    expect(await runtime.invoke(priced, { sku: "book" }, { clients })).toBe(1_000);
  } finally {
    await cache.close();
  }
});
