/** Verifies the guide's registration commits both records or rolls both back, on the in-memory test database. */
import { expect, test } from "vitest";
import { defineDatabase } from "relkit/database";
import { createTestDatabase, invokeFunction } from "@relkit/testing";
import { User } from "@app/services/database/entities/user.entity.js";
import { Membership } from "@app/services/database/entities/membership.entity.js";
import { registerMember } from "@app/services/users/functions/register-member.function.js";

for (const failMembership of [false, true]) {
  test(
    failMembership ? "registration rolls back both records" : "registration saves both records",
    async () => {
      const service = defineDatabase({
        entities: { users: User, memberships: Membership },
        extend: {
          memberships: (repo) => ({
            insert: async (args) => {
              const membership = await repo.insert(args);
              if (failMembership) throw new Error("membership unavailable");
              return membership;
            },
          }),
        },
      });
      const handle = await createTestDatabase(service);
      try {
        const registration = invokeFunction(
          registerMember,
          { email: "member@example.com", organizationId: "bookshop" },
          { context: ({ signal }) => ({ signal, database: handle.context as never }) },
        );
        if (failMembership) {
          await expect(registration).rejects.toThrow();
          expect(await handle.context.users.findMany()).toEqual([]);
          expect(await handle.context.memberships.findMany()).toEqual([]);
        } else {
          const result = await registration;
          expect(
            await handle.context.users.findOne({ where: { id: result.userId } }),
          ).toMatchObject({ email: "member@example.com" });
          expect(
            await handle.context.memberships.findOne({ where: { id: result.membershipId } }),
          ).toMatchObject({ userId: result.userId, organizationId: "bookshop", role: "member" });
        }
      } finally {
        await handle.close();
      }
    },
  );
}
