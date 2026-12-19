/** Lists the payments, and tells whether any other accessor of the database is reachable. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const list = defineFunction({
  input: s.object({}),
  output: s.object({ orders: s.array(s.string()), accessors: s.array(s.string()) }),
  dependencies: { databases: ["database"] },
  handler: async (_input, context) => {
    const rows = await context.database.payments.findMany({ limit: 20 });
    const accessors = Object.keys(context.database).filter((key) => key !== "transaction");
    return { orders: rows.map((row) => row.orderId).sort(), accessors: accessors.sort() };
  },
});
