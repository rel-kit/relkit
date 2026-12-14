/** Creates an order. Its word comes from its `id`, and it calls another function by name. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const createOrder = defineFunction({
  id: "createOrder",
  input: s.object({ orderId: s.string() }),
  output: s.object({ total: s.number() }),
  dependencies: { functions: ["orders.getOrder"] },
  handler: async (input, context) => context.functions.orders.getOrder(input),
});
