/** Refunds an order; the importer decides who may call it. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const refund = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({ refunded: s.string() }),
  handler: async ({ orderId }) => ({ refunded: orderId }),
});
