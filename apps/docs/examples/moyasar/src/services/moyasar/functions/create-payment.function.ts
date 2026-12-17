/** Charges an order: reads the importer's props and calls its hooks. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

// #region use
export const createPayment = defineFunction({
  input: z.object({ orderId: z.string(), amount: z.number() }),
  output: z.object({ email: z.string(), amount: z.string(), note: z.string() }),
  dependencies: { hooks: ["moyasar.getCustomer", "moyasar.receiptNote"] },
  handler: async ({ orderId, amount }, context) => {
    const customer = await context.hooks.moyasar.getCustomer({ orderId });
    const note = await context.hooks.moyasar.receiptNote({ orderId });
    return { email: customer.email, amount: `${amount} ${context.props.currency}`, note };
  },
});
// #endregion use
