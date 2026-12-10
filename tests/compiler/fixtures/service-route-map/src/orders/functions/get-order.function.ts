import { defineFunction } from "relkit";
import { s } from "relkit/schema";

export default defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({ orderId: s.string() }),
  handler: async ({ orderId }) => ({ orderId }),
});
