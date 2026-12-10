import { defineFunction } from "relkit";
import { s } from "relkit/schema";

const getOrder = defineFunction({
  id: "collision.get",
  input: s.object({ id: s.string() }),
  output: s.object({ id: s.string() }),
  handler: async (input) => input,
});

export default getOrder;
