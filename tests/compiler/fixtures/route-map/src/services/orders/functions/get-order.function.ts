import { defineFunction } from "relkit";
import { s } from "relkit/schema";

export const getOrder = defineFunction({
  input: s.object({ orderId: s.string(), expand: s.string().optional() }),
  output: s.object({ orderId: s.string() }),
  handler: async ({ orderId }) => ({ orderId }),
});
