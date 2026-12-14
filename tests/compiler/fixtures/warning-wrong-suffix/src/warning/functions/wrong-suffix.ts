import { defineFunction } from "relkit";
import { s } from "relkit/schema";

export const suffix = defineFunction({
  id: "suffix",
  input: s.object({ value: s.string() }),
  output: s.object({ value: s.string() }),
  handler: async (input) => input,
});
