/** Answers whether a request may reach the orders routes. A stand-in check: it reads only the header's form. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const authorizeOrder = defineFunction({
  input: z.object({ authorization: z.string() }),
  output: z.object({ allowed: z.boolean() }),
  handler: async ({ authorization }) => ({ allowed: authorization.startsWith("Bearer ") }),
});
