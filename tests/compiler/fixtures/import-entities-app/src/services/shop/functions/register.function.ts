/** Registers a customer for an order, in the application's own table. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const register = defineFunction({
  input: s.object({ orderId: s.string(), email: s.string() }),
  output: s.object({ id: s.number() }),
  dependencies: { databases: ["database"] },
  handler: async ({ orderId, email }, context) => ({
    id: (await context.database.customers.insert({ data: { orderId, email } })).id,
  }),
});
