/** Exercises a relkit/database service on real SQLite: an entity's extend method and replaced
 * built-in, a rolled-back transaction, the validation of entities and services, and a close that
 * runs once.
 */
import { expect, test } from "bun:test";
import { defineDatabase, defineEntity } from "relkit/database";
import { activateDatabaseService } from "relkit/database/server";
import { sqliteDialect } from "relkit/runtime/bun/sqlite";

const User = defineEntity("User", (t) => ({
  id: t.id(),
  email: t.string().unique(),
  active: t.boolean().default(true),
}));

const service = defineDatabase({
  entities: { users: User },
  extend: {
    users: (repo) => ({
      byEmail: (email: string) => repo.findMany({ where: { email } }),
      findOne: async (args) => {
        const user = await repo.findOne(args);
        return user?.active === false ? null : user;
      },
    }),
  },
});

test("binds extend methods and transactions, and closes once", async () => {
  const active = await activateDatabaseService(service, {
    connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect,
  });
  await active.createSchema();
  const users = active.context.users;
  const inserted = await users.insert({ data: { email: "one@example.com" } });
  expect(await users.byEmail("one@example.com")).toEqual([inserted]);
  await users.update({ where: { id: inserted.id }, data: { active: false } });
  expect(await users.findOne({ where: { id: inserted.id } })).toBeNull();

  await expect(
    active.context.transaction(async (transaction) => {
      await transaction.users.insert({ data: { email: "rollback@example.com" } });
      throw new Error("rollback");
    }),
  ).rejects.toThrow("rollback");
  expect(await users.findMany({ where: { email: "rollback@example.com" } })).toEqual([]);

  const closing = active.close();
  expect(active.close()).toBe(closing);
  await closing;
});

test("validates entities and services", () => {
  expect(() => defineEntity("", (t) => ({ id: t.id() }))).toThrow();
  expect(() => defineDatabase({ entities: {} })).toThrow();
  expect(() =>
    defineDatabase({ entities: { users: User }, client: () => ({}) } as never),
  ).toThrow();
});
