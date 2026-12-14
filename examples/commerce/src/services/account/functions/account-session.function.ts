/** Reads the invocation's native auth session and returns validated authenticated/user identity fields. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const accountSession = defineFunction({
  input: z.object({}),
  output: z.object({ authenticated: z.boolean(), userId: z.string().optional() }),
  handler: async (_input, context) => {
    const session = await context.auth.getSession();
    return session === null
      ? { authenticated: false }
      : { authenticated: true, userId: session.user.id };
  },
});
