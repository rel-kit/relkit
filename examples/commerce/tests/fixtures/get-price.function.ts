/** Exercises the real prices dependency with a logged cache-miss producer and validated SKU/price results. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const getPrice = defineFunction({
  input: z.object({ sku: z.string().min(1) }),
  output: z.object({ sku: z.string(), unitPriceCents: z.number().int().nonnegative() }),

  // #region get-or-set
  dependencies: { cache: ["orders.prices"] },

  handler: async ({ sku }, context) => {
    const unitPriceCents = await context.cache.orders.prices.getOrSet({ sku }, async () => {
      // Runs on a cache miss. Replace the demo price with your database lookup.
      context.log.info("price.loaded", { sku });
      return 1_000;
    });

    return { sku, unitPriceCents };
  },
  // #endregion get-or-set
});
