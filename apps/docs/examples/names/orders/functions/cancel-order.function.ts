/** Cancels an order and refunds it, reaching billing through a whole-service entry. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

// #region whole-service
export const cancelOrder = defineFunction({
  // #endregion whole-service
  input: z.object({ receipt: z.string().min(1) }),
  output: z.object({ refunded: z.boolean() }),
  // #region whole-service
  dependencies: { functions: ["billing"] },
  handler: async ({ receipt }, context) => context.functions.billing.refund({ receipt }),
});
// #endregion whole-service
