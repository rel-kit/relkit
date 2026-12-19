/** Refunds part of a payment, through the relation between the export's own entities. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const refund = defineFunction({
  input: s.object({ payment: s.number(), amount: s.number() }),
  output: s.object({ refunded: s.number() }),
  dependencies: { databases: ["database"] },
  handler: async ({ payment, amount }, context) => {
    await context.database.refunds.insert({ data: { payment, amount } });
    return { refunded: await context.database.refunds.count({ where: { payment } }) };
  },
});
