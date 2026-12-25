/** Removes what the notifications service holds of a user whose account is deleted. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

// #region remove-user
export const deleteAccount = defineFunction({
  input: z.object({ userId: z.string() }),
  output: z.object({}),
  dependencies: { functions: ["notifications.removeUser"] },
  handler: async ({ userId }, context) => {
    await context.functions.notifications.removeUser({ userId });
    return {};
  },
});
// #endregion remove-user
