/** Places an order again: it calls a function by name, and imports another one's type. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import type { getOrder } from "./get-order.function.js";

/** The descriptor of the function that reads an order, by import. */
export type GetOrder = typeof getOrder;

export const reorder = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({ total: s.number() }),
  dependencies: { functions: ["orders.createOrder"] },
  handler: async (input, context) => context.functions.orders.createOrder(input),
});
