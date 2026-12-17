/** Reads the import's payments through the prefixed accessor. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const report = defineFunction({
  input: s.object({}),
  output: s.object({ orders: s.array(s.string()), total: s.number() }),
  dependencies: { databases: ["database"] },
  handler: async (_input, context) => {
    const rows = await context.database.paymentsPayments.findMany({ limit: 20 });
    return {
      orders: rows.map((row) => row.orderId).sort(),
      total: rows.reduce((sum, row) => sum + row.amount, 0),
    };
  },
});
