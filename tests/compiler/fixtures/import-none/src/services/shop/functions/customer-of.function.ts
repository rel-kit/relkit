/** The customer of an order. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const customerOf = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({ email: s.string() }),
  handler: async ({ orderId }) => ({ email: `${orderId}@shop.example.com` }),
});
