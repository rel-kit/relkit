import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

// The earlier form: the export is not named for its word, sayHello.
export const greet = defineFunction({
  id: "sayHello",
  input: s.object({ name: s.string() }),
  output: s.object({ message: s.string() }),
  handler: async (input) => ({ message: `Hello, ${input.name}` }),
});
