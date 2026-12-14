/** Creates the user and the membership in one transaction, so a failed membership leaves no user. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const registerMember = defineFunction({
  input: z.object({ email: z.string().email(), organizationId: z.string().min(1) }),
  output: z.object({ userId: z.number(), membershipId: z.number() }),
  handler: async ({ email, organizationId }, context) =>
    context.database.transaction(async (tx) => {
      const user = await tx.users.insert({ data: { email } });
      const membership = await tx.memberships.insert({
        data: { organizationId, userId: user.id, role: "member" },
      });
      return { userId: user.id, membershipId: membership.id };
    }),
});
