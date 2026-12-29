/**
 * Runs the repository methods against an in-memory SQLite database: reads with operators and
 * `populate`, the key rules of `update`, `delete` and `upsert`, the `undefined` rule, bulk methods,
 * transactions and `extend` replacements.
 */
import { afterEach, beforeEach, expect, test } from "vitest";
import { sql } from "../../src/database/index.js";
import { openMemory } from "./fixtures.js";

let active: Awaited<ReturnType<typeof openMemory>>;
beforeEach(async () => {
  active = await openMemory();
});
afterEach(() => active.close());

test("inserts, reads with operators and populate, and returns plain rows", async () => {
  const db = active.context;
  const user = await db.users.insert({ data: { email: "a@acme.com" } });
  expect(user).toMatchObject({ id: 1, email: "a@acme.com", active: true, status: null });
  expect(user.createdAt).toBeInstanceOf(Date);
  await db.memberships.insert({ data: { organizationId: "org", user: user.id } });
  expect(await db.users.byEmailDomain("acme.com")).toHaveLength(1);
  const loaded = await db.users.findOneOrFail({
    where: { id: user.id },
    populate: ["memberships"],
  });
  expect(loaded.memberships).toEqual([
    expect.objectContaining({ organizationId: "org", role: "member", user: 1 }),
  ]);
  const membership = await db.memberships.findOne({
    where: { organizationId: "org" },
    populate: ["user"],
  });
  expect(membership?.user).toMatchObject({ email: "a@acme.com" });
  (user as { email: string }).email = "changed@acme.com";
  expect((await db.users.findOne({ where: { id: user.id } }))?.email).toBe("a@acme.com");
  expect(
    await db.users.findMany({ where: { id: { $in: [1, 2] } }, orderBy: { id: "desc" } }),
  ).toHaveLength(1);
  expect(await db.users.count()).toBe(1);
});

test("update, upsert and delete take one complete key", async () => {
  const db = active.context;
  const user = await db.users.insert({ data: { email: "b@acme.com" } });
  expect(await db.users.update({ where: { id: user.id }, data: { status: "open" } })).toMatchObject(
    { status: "open" },
  );
  expect(await db.users.update({ where: { id: 99 }, data: { status: "open" } })).toBeNull();
  await expect(
    // @ts-expect-error -- status is not a unique key.
    db.users.update({ where: { status: "open" }, data: { active: false } }),
  ).rejects.toMatchObject({ code: "RELKIT_DB_WRITE_KEY" });
  // @ts-expect-error -- id must be defined.
  await expect(db.users.delete({ where: { id: undefined } })).rejects.toMatchObject({
    code: "RELKIT_DB_WRITE_KEY",
  });
  expect((await db.users.findOne({ where: { id: user.id } }))?.active).toBe(true);
  const created = await db.users.upsert({
    where: { email: "c@acme.com" },
    create: { email: "c@acme.com" },
    update: { active: false },
  });
  expect(created).toMatchObject({ email: "c@acme.com", active: true });
  const updated = await db.users.upsert({
    where: { email: "c@acme.com" },
    create: { email: "c@acme.com" },
    update: { active: false },
  });
  expect(updated).toMatchObject({ id: created.id, active: false });
  await expect(
    // @ts-expect-error -- active is not a unique key.
    db.users.upsert({ where: { active: true }, create: { email: "d@x" }, update: {} }),
  ).rejects.toMatchObject({ code: "RELKIT_DB_UPSERT_KEY" });
  expect(
    await db.memberships.upsert({
      where: { organizationId: "o", user: user.id },
      create: { organizationId: "o", user: user.id },
      update: {},
    }),
  ).toMatchObject({ role: "member" });
  expect(await db.users.delete({ where: { email: "c@acme.com" } })).toMatchObject({
    id: created.id,
  });
  expect(await db.users.delete({ where: { email: "c@acme.com" } })).toBeNull();
});

test("concurrent upserts of one key leave one row", async () => {
  const db = active.context;
  const args = {
    where: { email: "e@acme.com" },
    create: { email: "e@acme.com" },
    update: { status: "open" as const },
  };
  await Promise.all([db.users.upsert(args), db.users.upsert(args), db.users.upsert(args)]);
  expect(await db.users.count({ where: { email: "e@acme.com" } })).toBe(1);
});

test("an undefined filter is dropped in reads and fails bulk writes", async () => {
  const db = active.context;
  await db.users.insertMany({ data: [{ email: "1@x" }, { email: "2@x", status: "open" }] });
  const status: "open" | undefined = undefined as "open" | undefined;
  expect(await db.users.findMany({ where: { status } })).toHaveLength(2);
  expect(await db.users.findMany({ where: { status: null } })).toHaveLength(1);
  await expect(db.users.deleteMany({ where: { status } })).rejects.toMatchObject({
    code: "RELKIT_DB_FILTER_UNDEFINED",
  });
  expect(await db.users.count()).toBe(2);
  expect(await db.users.updateMany({ where: { status: "open" }, data: { active: false } })).toBe(1);
  expect((await db.users.findMany({ where: { email: "2@x" } }))[0]?.active).toBe(false);
  expect(await db.users.deleteMany({ where: { active: false } })).toBe(1);
  await expect(db.users.findMany({ limit: 1_001 })).rejects.toMatchObject({
    code: "RELKIT_DB_PAGE",
  });
});

test("transaction commits together, rolls back on throw, and nests in a savepoint", async () => {
  const db = active.context;
  await expect(
    db.transaction(async (tx) => {
      await tx.users.insert({ data: { email: "rb@x" } });
      throw new Error("rollback");
    }),
  ).rejects.toThrow("rollback");
  expect(await db.users.count()).toBe(0);
  await db.transaction(async (tx) => {
    await tx.users.insert({ data: { email: "outer@x" } });
    await expect(
      tx.transaction(async (inner) => {
        await inner.users.insert({ data: { email: "inner@x" } });
        throw new Error("inner");
      }),
    ).rejects.toThrow("inner");
    expect(await tx.users.byEmailDomain("x")).toHaveLength(1);
  });
  expect((await db.users.findMany()).map((row) => row.email)).toEqual(["outer@x"]);
});

test("a replaced method hides rows and the built-in stays reachable", async () => {
  const db = active.context;
  const user = await db.users.insert({ data: { email: "off@x", active: false } });
  expect(await db.users.findOne({ where: { id: user.id } })).toBeNull();
  expect(await db.users.findMany({ where: { id: user.id } })).toHaveLength(1);
});

test("update and upsert are one statement with returning on SQLite", async () => {
  const db = active.context;
  const user = await db.users.insert({ data: { email: "s@x" } });
  const connection = active.orm.em.getConnection();
  const statements: string[] = [];
  const execute = connection.execute.bind(connection);
  connection.execute = ((query: string | object, ...rest: never[]) => {
    statements.push(
      typeof query === "string" ? query : String((query as { sql?: string }).sql ?? query),
    );
    return execute(query as never, ...rest);
  }) as typeof connection.execute;
  await db.users.update({ where: { id: user.id }, data: { active: false } });
  await db.users.upsert({
    where: { email: "s@x" },
    create: { email: "s@x" },
    update: { active: true },
  });
  connection.execute = execute;
  expect(statements).toHaveLength(2);
  expect(statements[0]).toMatch(/^update .* returning /);
  expect(statements[1]).toMatch(/^insert into .* on conflict .* do update set .* returning /);
});

test("an extension on tx runs in the transaction and a replacement does not call itself", async () => {
  const db = active.context;
  await expect(
    db.transaction(async (tx) => {
      await tx.users.insert({ data: { email: "in@tx.dev" } });
      expect(await tx.users.byEmailDomain("tx.dev")).toHaveLength(1);
      expect(await tx.users.findOne({ where: { email: "in@tx.dev" } })).toMatchObject({
        active: true,
      });
      throw new Error("undo");
    }),
  ).rejects.toThrow("undo");
  expect(await db.users.byEmailDomain("tx.dev")).toHaveLength(0);
});

test("a sqlite() entry waits for the write lock of another process", async () => {
  expect(await active.context.query<{ timeout: number }>(sql`pragma busy_timeout`)).toEqual([
    { timeout: 5_000 },
  ]);
});
