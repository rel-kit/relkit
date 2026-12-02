/** Greets a validated name with the word the environment configures. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export default defineFunction({
  id: "greeting.greet",
  input: z.object({ name: z.string().min(1) }),
  output: z.object({ message: z.string() }),
  handler: async ({ name }, context) => ({ message: `${context.env.CORE_GREETING}, ${name}!` }),
});
