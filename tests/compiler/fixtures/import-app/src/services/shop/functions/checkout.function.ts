/** Checks an order out through the imported payments service. */
// #region call
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const checkout = defineFunction({
  input: s.object({ orderId: s.string(), amount: s.number() }),
  output: s.object({ reference: s.string(), email: s.string() }),
  dependencies: { functions: ["payments.charge"] },
  handler: async ({ orderId, amount }, context) => {
    const paid = await context.functions.payments.charge({ orderId, amount });
    return { reference: paid.reference, email: paid.email };
  },
});
// #endregion call
