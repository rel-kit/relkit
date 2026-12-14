/** Creates an order: caps the quantity, prices it from the cache and charges it through billing. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

// #region dependencies
export const createOrder = defineFunction({
  // #endregion dependencies
  input: z.object({ sku: z.string().min(1), quantity: z.number().int().positive() }),
  output: z.object({ totalCents: z.number().int().nonnegative(), receipt: z.string() }),
  // #region dependencies
  dependencies: {
    cache: ["orders.prices"],
    functions: ["billing.charge"],
    constants: ["orders.limits"],
  },
  handler: async (input, context) => {
    const quantity = Math.min(input.quantity, context.constants.orders.limits.maxItems);
    const unitCents = await context.cache.orders.prices.getOrSet(
      { sku: input.sku },
      async () => 1_000,
    );
    const totalCents = unitCents * quantity;
    const { receipt } = await context.functions.billing.charge({ totalCents });
    return { totalCents, receipt };
  },
});
// #endregion dependencies
