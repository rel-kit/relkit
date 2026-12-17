import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const capture = defineFunction({
  input: s.object({ path: s.string() }),
  output: s.object({ captured: s.boolean() }),
  handler: () => ({ captured: true }),
});
