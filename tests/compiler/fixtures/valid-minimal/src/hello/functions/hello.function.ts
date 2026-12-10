import { defineFunction } from "relkit";
import { s } from "relkit/schema";

const hello = defineFunction({
  id: "hello.say-hello",
  input: s.object({ name: s.string() }),
  output: s.object({ message: s.string() }),
  handler: async (input, context) => {
    context.log.info("hello invoked", { name: input.name });
    return { message: `Hello, ${input.name}` };
  },
});

export default hello;
