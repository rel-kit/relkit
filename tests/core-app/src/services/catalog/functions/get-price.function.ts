/** Reads a price from the cache alone. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import prices from "../cache/prices.cache.js";

export default defineFunction({
  id: "catalog.get-price",
  input: z.object({ sku: z.string() }),
  output: z.object({ price: z.number().int().nullable() }),
  dependencies: { cache: { prices } },
  handler: async ({ sku }, context) => ({
    price: (await context.cache.prices.get({ sku })) ?? null,
  }),
});
