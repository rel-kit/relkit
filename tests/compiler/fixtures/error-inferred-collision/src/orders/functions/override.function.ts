import { defineFunction } from "relkit";
import { s } from "relkit/schema";

export default defineFunction({
  id: "orders.get-order",
  input: s.object({ value: s.string() }),
  output: s.object({ value: s.string() }),
  handler: async (input) => input,
});
