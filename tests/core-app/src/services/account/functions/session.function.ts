/** Reads the invocation's native session and returns validated authentication and user identity fields. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const session = defineFunction({
  input: z.object({}),
  output: z.object({ authenticated: z.boolean(), userId: z.string().optional() }),
  handler: async (_input, context) => {
    const current = await context.auth.getSession();
    return current === null
      ? { authenticated: false }
      : { authenticated: true, userId: current.user.id };
  },
});
