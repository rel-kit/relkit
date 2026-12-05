/** The data-model example's database service, functions and tests, ported to MikroORM by hand. */
import assert from "node:assert/strict";
import type { EntitySchema } from "@mikro-orm/core";
import { Membership, MongoMembership, MongoUser, User } from "./entities.ts";
import { makeDb, type Db, type Extend } from "./service.ts";
import { openOrm, type Kind } from "./orm.ts";

/** users: one added method (`byEmailDomain`), one more (`findOneAndUpdate`), one replaced (`findOne`). */
export const usersExtend: Extend = (repo) => ({
  byEmailDomain: async (domain: string) => {
    const rows = await repo.findMany({ limit: 1_000 });
    return rows.filter((row) => String(row.email).endsWith(`@${domain}`));
  },
  findOneAndUpdate: async (args: { where: { id: unknown }; data: Record<string, unknown> }) => {
    const existing = await repo.findOne({ where: { id: args.where.id } });
    if (existing === null || existing.active === false) return null;
    return repo.update(args);
  },
  findOne: async (args: { where: Record<string, unknown> }) => {
    const user = await repo.findOne(args);
    return user?.active === false ? null : user;
  },
});

export const registerMember = (input: { email: string; organizationId: string }, database: Db) =>
  database.transaction(async (tx) => {
    const user = await tx.users.insert({ data: { email: input.email } });
    const membership = await tx.memberships.insert({ data: { organizationId: input.organizationId, userId: user.id, role: "member" } });
    return { userId: user.id, membershipId: membership.id };
  });

export const updateUserEmail = async (input: { userId: unknown; email: string }, database: Db) => {
  const row = await database.users.update({ where: { id: input.userId }, data: { email: input.email } });
  return row === null ? null : { userId: row.id, email: row.email };
};

const entitiesOf = (kind: Kind): Record<string, EntitySchema> =>
  (kind.startsWith("mongo") ? { users: MongoUser, memberships: MongoMembership } : { users: User, memberships: Membership }) as never;

const crud = async (db: Db, missingId: unknown) => {
  const user = await db.users.insert({ data: { email: "one@example.com" } });
  assert.equal(user.active, true);
  assert.deepEqual(await (db.users.byEmailDomain as any)("example.com"), [user]);
  assert.equal(((await (db.users.findOneAndUpdate as any)({ where: { id: user.id }, data: { active: false } })) as any).active, false);
  assert.equal(await db.users.findOne({ where: { id: user.id } }), null, "replaced findOne hides inactive");
  assert.equal((await db.users.findMany({ where: { active: false }, limit: 10 })).length, 1);
  const second = await db.users.upsert({ where: { email: "two@example.com" }, create: { email: "two@example.com" }, update: { active: true } });
  const again = await db.users.upsert({ where: { email: "two@example.com" }, create: { email: "two@example.com" }, update: { active: false } });
  assert.deepEqual([again.id, again.active], [second.id, false]);
  assert.equal(((await db.users.update({ where: { id: second.id }, data: { active: true } })) as any).active, true);
  assert.equal((await db.users.findMany({ where: { active: true }, orderBy: { field: "id", direction: "asc" }, limit: 10, offset: 0 })).length, 1);
  assert.equal(((await db.users.delete({ where: { id: second.id } })) as any).id, second.id);
  assert.equal(await db.users.findOne({ where: { id: second.id } }), null);
  assert.equal(await db.users.update({ where: { id: missingId }, data: { active: true } }), null);
  return user;
};

const selectors = async (db: Db, user: Record<string, unknown>) => {
  await db.memberships.insert({ data: { organizationId: "org", userId: user.id, role: "owner" } });
  assert.equal(((await db.memberships.findOne({ where: { organizationId: "org", userId: user.id } })) as any).role, "owner");
  await assert.rejects(db.memberships.findOne({ where: { organizationId: "org" } }), /complete primary or unique constraint/);
  await assert.rejects(db.users.findMany({ limit: 1_001 }), /limit is invalid/);
};

const contracts = async (db: Db, kind: Kind) => {
  await assert.rejects(db.transaction(async (tx) => {
    await tx.users.insert({ data: { email: "rollback@example.com" } });
    throw new Error("rollback");
  }), /rollback/);
  assert.deepEqual(await db.users.findMany({ where: { email: "rollback@example.com" } }), []);
  if (kind.startsWith("mongo")) return;
  // Nested transactions now join the caller in a savepoint: the inner failure leaves the outer write.
  await db.transaction(async (tx) => {
    await tx.users.insert({ data: { email: "outer@example.com" } });
    await assert.rejects(tx.transaction(async (inner) => {
      await inner.users.insert({ data: { email: "inner@example.com" } });
      throw new Error("inner");
    }));
  });
  assert.equal((await db.users.findMany({ where: { email: { $in: ["outer@example.com", "inner@example.com"] } } as never })).length, 1);
};

const functions = async (db: Db, missingId: unknown) => {
  const member = await registerMember({ email: "member@example.com", organizationId: "org" }, db);
  assert.equal(((await db.memberships.findOne({ where: { organizationId: "org", userId: member.userId } })) as any).role, "member");
  assert.deepEqual(await updateUserEmail({ userId: member.userId, email: "changed@example.com" }, db), { userId: member.userId, email: "changed@example.com" });
  assert.equal(await updateUserEmail({ userId: missingId, email: "missing@example.com" }, db), null);
};

const registration = async (kind: Kind, failMembership: boolean) => {
  const orm = await openOrm(kind);
  try {
    let written = false;
    const db = makeDb(orm.em.fork(), entitiesOf(kind), {
      users: usersExtend,
      memberships: (repo) => ({
        insert: async (args: { data: Record<string, unknown> }) => {
          const membership = await repo.insert(args);
          written = true;
          if (failMembership) throw new Error("membership unavailable");
          return membership;
        },
      }),
    });
    const result = registerMember({ email: "member@example.com", organizationId: "bookshop" }, db);
    if (failMembership) {
      await assert.rejects(result);
      assert.equal(written, true);
      assert.deepEqual(await db.users.findMany(), []);
      assert.deepEqual(await db.memberships.findMany(), []);
    } else {
      const { userId, membershipId } = await result;
      assert.equal(((await db.users.findOne({ where: { id: userId } })) as any).email, "member@example.com");
      assert.equal(((await db.memberships.findOne({ where: { id: membershipId } })) as any).organizationId, "bookshop");
    }
  } finally {
    await orm.close(true);
  }
};

/** @returns The names of the tests that passed; throws on the first failure. */
export const runDataModelTests = async (kind: Kind) => {
  const passed: string[] = [];
  const missingId = kind.startsWith("mongo") ? "000000000000000000000000" : 999_999;
  const orm = await openOrm(kind);
  try {
    const db = makeDb(orm.em.fork(), entitiesOf(kind), { users: usersExtend });
    const user = await crud(db, missingId);
    passed.push("crud, added and replaced methods, upsert, update, delete");
    await selectors(db, user);
    passed.push("composite selectors and invalid arguments");
    await contracts(db, kind);
    passed.push("transaction rollback and nested savepoint");
    await functions(db, missingId);
    passed.push("registerMember and updateUserEmail");
  } finally {
    await orm.close(true);
  }
  await registration(kind, false);
  passed.push("registration saves both records");
  await registration(kind, true);
  passed.push("registration rolls back both records");
  return passed;
};

if (import.meta.main ?? process.argv[1]?.endsWith("data-model.ts")) {
  const kind = (process.argv[2] ?? "sqlite") as Kind;
  const passed = await runDataModelTests(kind);
  console.log(JSON.stringify({ kind, runtime: (globalThis as any).Bun ? `bun ${(globalThis as any).Bun.version}` : `node ${process.version}`, passed }));
}
