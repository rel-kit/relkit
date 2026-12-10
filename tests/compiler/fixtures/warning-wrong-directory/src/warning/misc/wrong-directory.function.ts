import { defineFunction } from "relkit";
import { s } from "relkit/schema";

const warningDirectory = defineFunction({
  id: "warning.directory",
  input: s.object({ value: s.string() }),
  output: s.object({ value: s.string() }),
  handler: async (input) => input,
});

export default warningDirectory;
