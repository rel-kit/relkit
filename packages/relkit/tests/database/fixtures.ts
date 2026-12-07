/**
 * Entities and an in-memory SQLite activation shared by the database tests. The tests run on Node,
 * so the SQLite dialect is MikroORM's `NodeSqliteDialect` on `node:sqlite`.
 */
import { NodeSqliteDialect } from "@mikro-orm/sql";
import { defineDatabase, defineEntity } from "../../src/database/index.js";
import { activateDatabaseService } from "../../src/database/activate-database.js";

export const User = defineEntity(
  "User",
  (t) => ({
    id: t.id(),
    email: t.string().unique(),
    active: t.boolean().default(true),
    status: t.enum(["open", "closed"]).nullable(),
    memberships: () => t.hasMany(Membership, "user"),
    ...t.timestamps(),
  }),
  {
    extend: (repo) => ({
      byEmailDomain: (domain: string) =>
        repo.findMany({ where: { email: { $like: `%@${domain}` } } }),
    }),
  },
);

export const Membership = defineEntity(
  "Membership",
  (t) => ({
    id: t.id(),
    organizationId: t.string(),
    role: t.string().default("member"),
    user: () => t.belongsTo(User),
  }),
  { uniques: [["organizationId", "user"]] },
);

// A replacement that reads a row's fields sits in the service's extend: User and Membership name
// each other, and inside User's own declaration its row type is not known yet.
export const database = defineDatabase({
  entities: { users: User, memberships: Membership },
  default: true,
  extend: {
    users: (repo) => ({
      findOne: async (args) => {
        const user = await repo.findOne(args);
        return user?.active === false ? null : user;
      },
    }),
  },
});

/**
 * Opens the fixture service on a fresh in-memory SQLite database with its tables.
 * @returns The activation; the caller closes it.
 */
export async function openMemory() {
  const active = await activateDatabaseService(database, {
    connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect: (path) => new NodeSqliteDialect(path),
  });
  await active.createSchema();
  return active;
}
