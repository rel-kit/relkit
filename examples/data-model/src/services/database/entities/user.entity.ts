/** Users with a unique email; extend adds an email-domain lookup and an update that hides inactive rows, and replaces findOne to hide inactive users. */
import { defineEntity } from "relkit/database";

// #region users-entity
export const User = defineEntity(
  "User",
  (t) => ({
    id: t.id(),
    email: t.string().unique(),
    active: t.boolean().default(true),
  }),
  {
    // The table was created by the historical migrations, with the field names as column names.
    columns: "preserve",
    extend: (repo) => ({
      byEmailDomain: (domain: string) =>
        repo.findMany({ where: { email: { $like: `%@${domain}` } } }),
      findOneAndUpdate: async (args: Parameters<typeof repo.update>[0]) => {
        // The built-in findOne: inactive rows are visible here, so they can be refused.
        const existing = await repo.findOne({ where: args.where });
        if (existing === null || !existing.active) return null;
        return repo.update(args);
      },
      // #region user-overrides
      findOne: async (args) => {
        const user = await repo.findOne(args);
        return user?.active === false ? null : user;
      },
      // #endregion user-overrides
    }),
  },
);
// #endregion users-entity
