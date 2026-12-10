import { defineFunction } from "relkit";
import { s } from "relkit/schema";

export default defineFunction({
  input: s.object({ sku: s.string() }),
  output: s.object({ orderId: s.string() }),
  handler: async ({ sku }) => ({ orderId: `order-${sku}` }),
});
