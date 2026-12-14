/** Function in the list form of `dependencies` (design D3). */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const listOrder = defineFunction({
  input: s.object({ orderId: s.string(), sku: s.string() }),
  output: s.object({ totalCents: s.number().int() }),
  dependencies: {
    cache: ["orders.prices"],
    events: ["orders.placed"],
  },
  timeoutMs: 10_000,
  handler: async (input, context) => {
    const price = await context.cache.orders.prices.getOrSet({ sku: input.sku }, async () => 100);
    await context.events.orders.placed.publish({ orderId: input.orderId, quantity: 1 });
    return { totalCents: price };
  },
});
