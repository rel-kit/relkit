import { defineFunction } from "relkit";
import { s } from "relkit/schema";

const warningSuffix = defineFunction({
  id: "warning.suffix",
  input: s.object({ value: s.string() }),
  output: s.object({ value: s.string() }),
  handler: async (input) => input,
});

export default warningSuffix;
