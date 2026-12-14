import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import { unknownName } from "../errors/unknown-name.error.js";

export const sayHello = defineFunction({
  input: s.object({ name: s.string() }),
  output: s.object({ message: s.string() }),
  errors: [unknownName],
  handler: async (input) => {
    // The earlier form: the handler builds its declared error.
    if (input.name === "") throw new unknownName({ name: input.name });
    return { message: `Hello, ${input.name}` };
  },
});
