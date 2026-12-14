/** Reads a SKU's price from the cache; 0 when it is not cached. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const getPrice = defineFunction({
  input: z.object({ sku: z.string().min(1) }),
  output: z.number().int().nonnegative(),
  dependencies: { cache: ["orders.prices"] },
  handler: async (input, context) => (await context.cache.orders.prices.get(input)) ?? 0,
});
