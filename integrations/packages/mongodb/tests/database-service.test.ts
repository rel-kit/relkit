/**
 * The database service of `relkit/database` on a `mongo()` entry: the entry reads `MONGO_URL` (a
 * named entry `<KEY>_MONGO_URL` first) and never `DATABASE_URL`; against a live single-node replica
 * set the repository methods, a commit and a rollback work, with `id` as the ObjectId's hex string;
 * a caught duplicate key fails the invocation with `RELKIT_DB_TRANSACTION_ABORTED` and keeps
 * nothing; a nested call that fails after a write fails its caller; a `"per-call"` function goes
 * on after a failed write; `database.query` and Better Auth's table access are refused, since both
 * need SQL; and a standalone server is refused at start.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { defineApp, defineEnv } from "relkit/config";
import { defineDatabase, defineEntity, sql } from "relkit/database";
import {
  activateDatabaseService,
  databaseEntryConnection,
  databaseTables,
  runDatabaseInvocation,
} from "relkit/database/server";
import { mongo } from "../src/index.js";
import { acquireMongo, mongoAvailable } from "./mongo-harness.js";

const Account = defineEntity("Account", (t) => ({
  id: t.id("objectId"),
  email: t.string().unique(),
  plan: t.string().default("free"),
}));
const service = defineDatabase({ entities: { accounts: Account } });
const mongoDriver = () => import("../src/database/index.js");

test("the entry reads MONGO_URL, a named entry <KEY>_MONGO_URL first, never DATABASE_URL", () => {
  const app = defineApp({
    env: defineEnv({}),
    database: { default: mongo({ pool: { max: 3 } }), documents: mongo() },
  });
  const values = {
    DATABASE_URL: "postgres://u:p@localhost:5432/wrong",
    MONGO_URL: "mongodb://localhost:27017/a",
    DOCUMENTS_MONGO_URL: "mongodb://localhost:27017/b",
  };
  expect(databaseEntryConnection(app, undefined, values)).toEqual({
    entry: "default",
    adapterId: "mongo",
    url: values.MONGO_URL,
    poolMax: 3,
  });
  expect(databaseEntryConnection(app, "documents", values)?.url).toBe(values.DOCUMENTS_MONGO_URL);
  const { DOCUMENTS_MONGO_URL: _named, ...fallback } = values;
  expect(databaseEntryConnection(app, "documents", fallback)?.url).toBe(values.MONGO_URL);
  expect(() =>
    databaseEntryConnection(app, "documents", { DATABASE_URL: values.DATABASE_URL }),
  ).toThrow(/DOCUMENTS_MONGO_URL[\s\S]*MONGO_URL|MONGO_URL[\s\S]*DOCUMENTS_MONGO_URL/u);
  expect(() => mongo({ url: "postgres://u:p@localhost/a" })).toThrow(
    "mongodb or mongodb+srv protocol",
  );
  expect(mongo({ url: "mongodb+srv://u:p@cluster.example.net/app" })).toBeDefined();
  expect(() => mongo({ pool: { max: 0 } })).toThrow("pool max");
});

describe.skipIf(!mongoAvailable)("database service on MongoDB", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  /** Opens the service on a fresh database with its indexes. */
  const open = async () => {
    const database = (await acquireMongo())!;
    cleanups.push(database.close);
    const active = await activateDatabaseService(service, {
      connection: { entry: "default", adapterId: "mongo", url: database.url, poolMax: 4 },
      mongoDriver,
    });
    cleanups.push(active.close);
    await active.createSchema();
    const services = new Map([["main", active]]) as never;
    return { database, active, db: active.context, services };
  };
  type Db = Awaited<ReturnType<typeof open>>["db"];
  const emails = async (database: { db: import("mongodb").Db }) =>
    (await database.db.collection("accounts").find({}).sort({ email: 1 }).toArray()).map(
      (document) => `${document.email}:${document.plan}`,
    );

  test("repository methods, a commit and a rollback", async () => {
    const { database, db } = await open();
    const ada = await db.accounts.insert({ data: { email: "ada@x" } });
    expect(ada).toMatchObject({ email: "ada@x", plan: "free" });
    expect(ada.id).toMatch(/^[0-9a-f]{24}$/u);
    expect(await db.accounts.insertMany({ data: [{ email: "bob@x" }, { email: "cy@x" }] })).toBe(2);
    expect(await db.accounts.count({ where: {} })).toBe(3);
    expect(await db.accounts.findOne({ where: { id: ada.id } })).toMatchObject({ email: "ada@x" });
    expect(
      await db.accounts.update({ where: { id: ada.id }, data: { plan: "pro" } }),
    ).toMatchObject({ id: ada.id, plan: "pro" });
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
    const page = await db.accounts.findMany({ page: 1, perPage: 2, orderBy: { email: "asc" } });
    expect(page).toMatchObject({ total: 4, lastPage: 2, nextPage: 2 });
    expect(await db.accounts.delete({ where: { email: "cy@x" } })).toMatchObject({ email: "cy@x" });
    expect(await db.accounts.updateMany({ where: { plan: "team" }, data: { plan: "pro" } })).toBe(
      1,
    );
    // Commit: both writes land together.
    await db.transaction(async (tx) => {
      await tx.accounts.insert({ data: { email: "eve@x" } });
      await tx.accounts.update({ where: { email: "bob@x" }, data: { plan: "pro" } });
      // A nested transaction joins the open one on MongoDB.
      await tx.transaction((inner) => inner.accounts.insert({ data: { email: "fox@x" } }));
    });
    // Rollback: the throw undoes the insert.
    await expect(
      db.transaction(async (tx) => {
        await tx.accounts.insert({ data: { email: "fay@x" } });
        throw new Error("declined");
      }),
    ).rejects.toThrow("declined");
    expect(await emails(database)).toEqual([
      "ada@x:pro",
      "bob@x:pro",
      "dee@x:pro",
      "eve@x:free",
      "fox@x:free",
    ]);
    await expect(db.query(sql`select 1`)).rejects.toMatchObject({
      code: "RELKIT_DB_QUERY_DIALECT",
    });
    expect(() => databaseTables(db)).toThrow("Better Auth needs a SQL database");
  }, 60_000);

  test("an invocation commits, and a throw after a write keeps nothing", async () => {
    const { database, services } = await open();
    await runDatabaseInvocation(services, {}, async (invocation) => {
      const db = invocation.database("main") as Db;
      await db.accounts.insert({ data: { email: "kept@x" } });
      await db.accounts.insert({ data: { email: "kept2@x" } });
    });
    await expect(
      runDatabaseInvocation(services, {}, async (invocation) => {
        const db = invocation.database("main") as Db;
        await db.accounts.insert({ data: { email: "gone@x" } });
        throw new Error("handler failed");
      }),
    ).rejects.toThrow("handler failed");
    expect(await emails(database)).toEqual(["kept2@x:free", "kept@x:free"]);
  }, 60_000);

  test("a caught duplicate key fails the invocation with RELKIT_DB_TRANSACTION_ABORTED", async () => {
    const { database, db, services } = await open();
    await db.accounts.insert({ data: { email: "taken@x" } });
    let afterAbort: unknown;
    const run = runDatabaseInvocation(services, {}, async (invocation) => {
      const tx = invocation.database("main") as Db;
      await tx.accounts.insert({ data: { email: "first@x" } });
      await tx.accounts.insert({ data: { email: "taken@x" } }).catch(() => undefined);
      afterAbort = await tx.accounts.insert({ data: { email: "after@x" } }).catch((error) => error);
      return "response body";
    });
    await expect(run).rejects.toMatchObject({ code: "RELKIT_DB_TRANSACTION_ABORTED" });
    expect(afterAbort).toMatchObject({ code: "RELKIT_DB_TRANSACTION_ABORTED" });
    expect(await emails(database)).toEqual(["taken@x:free"]);
  }, 60_000);

  test("a nested call that fails after a write fails its caller", async () => {
    const { database, services } = await open();
    const caller = runDatabaseInvocation(services, {}, async (outer) => {
      await (outer.database("main") as Db).accounts.insert({ data: { email: "outer@x" } });
      // The nested call joins the caller's transaction and fails after its own write.
      await runDatabaseInvocation(services, { parent: outer }, async (inner) => {
        await (inner.database("main") as Db).accounts.insert({ data: { email: "inner@x" } });
        throw new Error("nested failed");
      }).catch(() => undefined);
      return "caller caught it";
    });
    await expect(caller).rejects.toMatchObject({ code: "RELKIT_DB_TRANSACTION_ABORTED" });
    expect(await emails(database)).toEqual([]);
  }, 60_000);

  test('a "per-call" function goes on after a failed write', async () => {
    const { database, db } = await open();
    await db.accounts.insert({ data: { email: "taken@x" } });
    // Outside an invocation transaction (`transaction: "per-call"`) each write commits on its own.
    await db.accounts.insert({ data: { email: "taken@x" } }).catch(() => undefined);
    await db.accounts.insert({ data: { email: "next@x" } });
    expect(await emails(database)).toEqual(["next@x:free", "taken@x:free"]);
  }, 60_000);

  test.skipIf(process.env.RELKIT_TEST_MONGO_STANDALONE_URL === undefined)(
    "a standalone server is refused with RELKIT_DB_TRANSACTIONS_REQUIRED",
    async () => {
      const database = (await acquireMongo(process.env.RELKIT_TEST_MONGO_STANDALONE_URL))!;
      cleanups.push(database.close);
      await expect(
        activateDatabaseService(service, {
          connection: { entry: "documents", adapterId: "mongo", url: database.url },
          mongoDriver,
        }),
      ).rejects.toMatchObject({
        code: "RELKIT_DB_TRANSACTIONS_REQUIRED",
        message: expect.stringContaining("database.documents"),
      });
    },
    60_000,
  );

  test('an entity without t.id("objectId") is refused on a mongo() entry', async () => {
    const database = (await acquireMongo())!;
    cleanups.push(database.close);
    const Plain = defineEntity("Plain", (t) => ({ id: t.id(), name: t.string() }));
    await expect(
      activateDatabaseService(defineDatabase({ entities: { plain: Plain } }), {
        connection: { entry: "default", adapterId: "mongo", url: database.url },
        mongoDriver,
      }),
    ).rejects.toThrow('t.id("objectId")');
  }, 60_000);
});
