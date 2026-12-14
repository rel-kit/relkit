/** Removes a cached price. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const dropPrice = defineFunction({
  input: z.object({ sku: z.string() }),
  output: z.object({ present: z.boolean() }),
  dependencies: { cache: ["catalog.prices"] },
  handler: async ({ sku }, context) => {
    await context.cache.catalog.prices.delete({ sku });
    return { present: await context.cache.catalog.prices.has({ sku }) };
  },
});
