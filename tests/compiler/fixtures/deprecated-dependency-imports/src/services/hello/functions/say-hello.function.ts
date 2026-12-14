import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import { greetings } from "../cache/greetings.cache.js";

export const sayHello = defineFunction({
  input: s.object({ name: s.string() }),
  output: s.object({ message: s.string() }),
  // The earlier form: a map of the imported cache.
  dependencies: { cache: { greetings } },
  handler: async (input, context) => {
    await context.cache.greetings.set({ name: input.name }, { count: 1 });
    return { message: `Hello, ${input.name}` };
  },
});
