/** Stores a price, with an optional lifetime. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import prices from "../cache/prices.cache.js";

export default defineFunction({
  id: "catalog.set-price",
  input: z.object({
    sku: z.string(),
    price: z.number().int().nonnegative(),
    ttlMs: z.number().int().positive().optional(),
  }),
  output: z.object({ stored: z.literal(true) }),
  dependencies: { cache: { prices } },
  handler: async ({ sku, price, ttlMs }, context) => {
    await context.cache.prices.set({ sku }, price, ttlMs === undefined ? {} : { ttlMs });
    return { stored: true as const };
  },
});
