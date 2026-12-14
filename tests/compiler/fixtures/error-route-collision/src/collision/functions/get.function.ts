import { defineFunction } from "relkit";
import { s } from "relkit/schema";

export const get = defineFunction({
  input: s.object({ id: s.string() }),
  output: s.object({ id: s.string() }),
  handler: async (input) => input,
});
