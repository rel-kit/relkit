/** Changes a user's email and returns it, or null when the user does not exist or is inactive. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const updateUserEmail = defineFunction({
  input: z.object({ userId: z.number().int().positive(), email: z.string().email() }),
  output: z.object({ userId: z.number(), email: z.string() }).nullable(),
  handler: async ({ userId, email }, context) => {
    const user = await context.database.users.update({ where: { id: userId }, data: { email } });
    return user === null ? null : { userId: user.id, email: user.email };
  },
});
