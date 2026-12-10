import { defineFunction } from "relkit";
import { s } from "relkit/schema";

const second = defineFunction({
  id: "duplicate.function",
  input: s.object({ value: s.string() }),
  output: s.object({ value: s.string() }),
  handler: async (input) => input,
});

export default second;
