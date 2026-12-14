import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const sayHello = defineFunction({
  id: "hello.say-hello",
  input: s.object({ name: s.string() }),
  output: s.object({ message: s.string() }),
  handler: async (input) => ({ message: `Hello, ${input.name}` }),
});
