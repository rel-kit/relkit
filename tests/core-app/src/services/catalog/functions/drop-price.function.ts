/** Removes a cached price. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import prices from "../cache/prices.cache.js";

export default defineFunction({
  id: "catalog.drop-price",
  input: z.object({ sku: z.string() }),
  output: z.object({ present: z.boolean() }),
  dependencies: { cache: { prices } },
  handler: async ({ sku }, context) => {
    await context.cache.prices.delete({ sku });
    return { present: await context.cache.prices.has({ sku }) };
  },
});
