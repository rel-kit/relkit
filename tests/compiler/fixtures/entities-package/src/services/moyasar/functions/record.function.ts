/** Records a payment for an order through the package's own accessor. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const record = defineFunction({
  input: s.object({ orderId: s.string(), amount: s.number() }),
  output: s.object({ id: s.number(), email: s.string() }),
  dependencies: { databases: ["database"], hooks: ["moyasar.customerOf"] },
  handler: async ({ orderId, amount }, context) => {
    const { email } = await context.hooks.moyasar.customerOf({ orderId });
    const row = await context.database.payments.insert({ data: { orderId, amount, email } });
    return { id: row.id, email };
  },
});
