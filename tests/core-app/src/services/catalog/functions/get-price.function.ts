/** Reads a price from the cache alone. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const getPrice = defineFunction({
  input: z.object({ sku: z.string() }),
  output: z.object({ price: z.number().int().nullable() }),
  dependencies: { cache: ["catalog.prices"] },
  handler: async ({ sku }, context) => ({
    price: (await context.cache.catalog.prices.get({ sku })) ?? null,
  }),
});
