import { defineFunction } from "relkit";
import { s } from "relkit/schema";

export const deleteOrder = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({ deleted: s.boolean() }),
  handler: async () => ({ deleted: true }),
});
