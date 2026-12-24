/**
 * The database service of `relkit/database` on a `mysql()` entry: the entry reads `MYSQL_URL` (a
 * named entry `<KEY>_MYSQL_URL` first) and never `DATABASE_URL`; against a live MySQL the
 * repository methods, a commit and a rollback work, and an `upsert` whose `create` sets a unique
 * column outside its `where` key fails with `RELKIT_DB_UPSERT_KEY` and changes no row.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { defineApp, defineEnv } from "relkit/config";
import { defineDatabase, defineEntity } from "relkit/database";
import { activateDatabaseService, databaseEntryConnection } from "relkit/database/server";
import { mysql } from "../src/index.js";
import { acquireMysql, mysqlAvailable } from "./mysql-harness.js";

const Account = defineEntity("Account", (t) => ({
  id: t.id(),
  email: t.string().unique(),
  handle: t.string().unique().nullable(),
  plan: t.string().default("free"),
}));
const service = defineDatabase({ entities: { accounts: Account } });

test("the entry reads MYSQL_URL, a named entry <KEY>_MYSQL_URL first, never DATABASE_URL", () => {
  const app = defineApp({
    env: defineEnv({}),
    database: { default: mysql({ pool: { max: 3 } }), reports: mysql() },
  });
  const values = {
    DATABASE_URL: "postgres://u:p@localhost:5432/wrong",
    MYSQL_URL: "mysql://u:p@localhost:3306/a",
    REPORTS_MYSQL_URL: "mysql://u:p@localhost:3306/b",
  };
  expect(databaseEntryConnection(app, undefined, values)).toEqual({
    entry: "default",
    adapterId: "mysql",
    url: values.MYSQL_URL,
    poolMax: 3,
  });
  expect(databaseEntryConnection(app, "reports", values)?.url).toBe(values.REPORTS_MYSQL_URL);
  const { REPORTS_MYSQL_URL: _named, ...fallback } = values;
  expect(databaseEntryConnection(app, "reports", fallback)?.url).toBe(values.MYSQL_URL);
  expect(() =>
    databaseEntryConnection(app, undefined, { DATABASE_URL: values.DATABASE_URL }),
  ).toThrow("MYSQL_URL");
  expect(() => mysql({ url: "postgres://u:p@localhost/a" })).toThrow("mysql protocol");
  expect(() => mysql({ pool: { max: 0 } })).toThrow("pool max");
  expect(() => mysql({ schema: "x" } as never)).toThrow("Unknown mysql option schema");
});

describe.skipIf(!mysqlAvailable)("database service on MySQL", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  /** Opens the service on a fresh database with its tables. */
  const open = async () => {
    const database = (await acquireMysql())!;
    cleanups.push(database.close);
    const active = await activateDatabaseService(service, {
      connection: { entry: "default", adapterId: "mysql", url: database.url, poolMax: 2 },
      mysqlDriver: () => import("../src/database/index.js"),
    });
    cleanups.push(active.close);
    await active.createSchema();
    return { database, active, db: active.context };
  };

  test("repository methods, a commit and a rollback", async () => {
    const { database, db } = await open();
    const ada = await db.accounts.insert({ data: { email: "ada@x", handle: "ada" } });
    expect(ada).toMatchObject({ email: "ada@x", plan: "free" });
    await db.accounts.insertMany({
      data: [
        { email: "bob@x", handle: "bob" },
        { email: "cy@x", handle: "cy" },
      ],
    });
    expect(await db.accounts.count({ where: {} })).toBe(3);
    expect(
      await db.accounts.update({ where: { id: ada.id }, data: { plan: "pro" } }),
    ).toMatchObject({ plan: "pro" });
    expect(
      await db.accounts.upsert({
        where: { email: "dee@x" },
        create: { plan: "free" },
        update: { plan: "team" },
      }),
    ).toMatchObject({ email: "dee@x", plan: "free" });
    expect(
      await db.accounts.upsert({ where: { email: "dee@x" }, create: {}, update: { plan: "team" } }),
    ).toMatchObject({ plan: "team" });
    expect(
      await db.accounts.findMany({ where: { plan: "free" }, orderBy: { email: "asc" } }),
    ).toEqual([
      expect.objectContaining({ email: "bob@x" }),
      expect.objectContaining({ email: "cy@x" }),
    ]);
    await db.accounts.delete({ where: { email: "cy@x" } });
    // Commit: both writes land together.
    await db.transaction(async (tx) => {
      await tx.accounts.insert({ data: { email: "eve@x", handle: "eve" } });
      await tx.accounts.update({ where: { email: "bob@x" }, data: { plan: "pro" } });
    });
    // Rollback: the throw undoes the insert.
    await expect(
      db.transaction(async (tx) => {
        await tx.accounts.insert({ data: { email: "fay@x", handle: "fay" } });
        throw new Error("declined");
      }),
    ).rejects.toThrow("declined");
    const emails = await database.query("select email, plan from accounts order by email");
    expect(emails).toEqual([
      { email: "ada@x", plan: "pro" },
      { email: "bob@x", plan: "pro" },
      { email: "dee@x", plan: "team" },
      { email: "eve@x", plan: "free" },
    ]);
  }, 60_000);

  test("an upsert in a transaction returns a row that another one stored after it began", async () => {
    const { db } = await open();
    const args = { where: { email: "ada@x" }, create: { plan: "pro" }, update: { plan: "pro" } };
    const [stored, found] = await db.transaction(async (tx) => {
      // The first read fixes what the transaction's plain reads see.
      await tx.accounts.count();
      return [await db.accounts.upsert(args), await tx.accounts.upsert(args)];
    });
    expect(found).toEqual(stored);
  }, 60_000);

  test("an upsert that sets a unique column outside its where key fails and changes no row", async () => {
    const { database, db } = await open();
    await db.accounts.insert({ data: { email: "ada@x", handle: "ada" } });
    await db.accounts.insert({ data: { email: "bob@x", handle: "bob" } });
    const before = await database.query("select * from accounts order by id");
    // `handle` is unique and not in `where`: `on duplicate key update` would hit bob's row.
    await expect(
      db.accounts.upsert({
        where: { email: "new@x" },
        create: { handle: "bob" },
        update: { plan: "pro" },
      }),
    ).rejects.toMatchObject({ code: "RELKIT_DB_UPSERT_KEY" });
    expect(await database.query("select * from accounts order by id")).toEqual(before);
  }, 60_000);
});
