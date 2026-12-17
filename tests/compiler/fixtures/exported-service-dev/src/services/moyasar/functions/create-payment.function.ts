/** Reads the props and calls a dev hook and a default hook. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const createPayment = defineFunction({
  input: s.object({ orderId: s.string(), amount: s.number() }),
  output: s.object({
    email: s.string(),
    amount: s.string(),
    sandbox: s.boolean(),
    note: s.string(),
  }),
  dependencies: { hooks: ["moyasar.getCustomer", "moyasar.receiptNote"] },
  handler: async ({ orderId, amount }, context) => {
    const customer = await context.hooks.moyasar.getCustomer({ orderId });
    const note = await context.hooks.moyasar.receiptNote({ orderId });
    const { currency, sandbox } = context.props;
    return { email: customer.email, amount: `${amount} ${currency}`, sandbox, note };
  },
});
