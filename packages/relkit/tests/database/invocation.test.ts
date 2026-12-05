/**
 * One session and transaction per invocation on SQLite: a returned value commits, a throw or an
 * abort rolls back, each write runs in its own savepoint so a caught failure undoes one call, a
 * nested call joins in a savepoint, two nested calls queue, a second invocation waits for the
 * first one's transaction, and writing to two databases is reported.
 */
import { NodeSqliteDialect } from "@mikro-orm/sql";
import { afterEach, beforeEach, expect, test } from "vitest";
import { activateDatabaseService } from "../../src/database/activate-database.js";
import { runDatabaseInvocation } from "../../src/database/database-invocation.js";
import { sql } from "../../src/database/index.js";
import type { Database } from "../../src/database/index.js";
import { database, openMemory } from "./fixtures.js";

type Db = Database<typeof database>;
let active: Awaited<ReturnType<typeof openMemory>>;
let services: ReadonlyMap<string, typeof active>;
beforeEach(async () => {
  active = await openMemory();
  services = new Map([["main", active]]);
});
afterEach(() => active.close());

const invoke = <Value>(
  run: (db: Db) => Promise<Value>,
  options: Parameters<typeof runDatabaseInvocation>[1] = {},
) =>
  runDatabaseInvocation(services as never, options, (invocation) =>
    run(invocation.database("main") as Db),
  );

test("a returned value commits every write together; a throw rolls them back", async () => {
  await invoke(async (db) => {
    await db.users.insert({ data: { email: "a@x" } });
    await db.users.insert({ data: { email: "b@x" } });
  });
  expect(await active.context.users.count()).toBe(2);
  await expect(
    invoke(async (db) => {
      await db.users.insert({ data: { email: "c@x" } });
      throw new Error("declared or thrown");
    }),
  ).rejects.toThrow("declared or thrown");
  expect(await active.context.users.count()).toBe(2);
});

test("an abort after the handler returned leaves no row", async () => {
  const controller = new AbortController();
  await expect(
    invoke(
      async (db) => {
        await db.users.insert({ data: { email: "aborted@x" } });
        controller.abort(new Error("client aborted"));
      },
      { signal: controller.signal },
    ),
  ).rejects.toThrow("client aborted");
  expect(await active.context.users.count()).toBe(0);
});

test("a caught unique-key failure undoes one call and a later write commits", async () => {
  await invoke(async (db) => {
    await db.users.insert({ data: { email: "dup@x" } });
    await expect(db.users.insert({ data: { email: "dup@x" } })).rejects.toThrow();
    await db.users.insert({ data: { email: "after@x" } });
    await db.query(sql`update users set active = ${false} where email = ${"after@x"}`);
  });
  expect(
    (await active.context.users.findMany({ orderBy: { id: "asc" } })).map((row) => [
      row.email,
      row.active,
    ]),
  ).toEqual([
    ["dup@x", true],
    ["after@x", false],
  ]);
});

test("a nested call joins in a savepoint: its failure leaves the caller's writes", async () => {
  await runDatabaseInvocation(services as never, {}, async (outer) => {
    const db = outer.database("main") as Db;
    await db.users.insert({ data: { email: "caller@x" } });
    await expect(
      runDatabaseInvocation(services as never, { parent: outer }, async (inner) => {
        await (inner.database("main") as Db).users.insert({ data: { email: "nested@x" } });
        throw new Error("nested failed");
      }),
    ).rejects.toThrow("nested failed");
    // Two nested calls started together queue their savepoints on the one session.
    await Promise.all(
      ["one@x", "two@x"].map((email) =>
        runDatabaseInvocation(services as never, { parent: outer }, async (inner) => {
          await (inner.database("main") as Db).users.insert({ data: { email } });
        }),
      ),
    );
  });
  expect(
    (await active.context.users.findMany({ orderBy: { id: "asc" } })).map((row) => row.email),
  ).toEqual(["caller@x", "one@x", "two@x"]);
  await expect(
    runDatabaseInvocation(services as never, {}, async (outer) => {
      await runDatabaseInvocation(services as never, { parent: outer }, async (inner) => {
        await (inner.database("main") as Db).users.insert({
          data: { email: "kept-then-undone@x" },
        });
      });
      throw new Error("caller failed after the nested call");
    }),
  ).rejects.toThrow("caller failed");
  expect(await active.context.users.count({ where: { email: "kept-then-undone@x" } })).toBe(0);
});

test("a second invocation on a sqlite() entry waits for the first one's transaction", async () => {
  const order: string[] = [];
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  const first = invoke(async (db) => {
    await db.users.insert({ data: { email: "first@x" } });
    order.push("first wrote");
    await held;
    order.push("first returns");
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  const second = invoke(async (db) => {
    await db.users.insert({ data: { email: "second@x" } });
    order.push("second wrote");
  });
  await new Promise((resolve) => setTimeout(resolve, 50));
  release();
  await Promise.all([first, second]);
  expect(order).toEqual(["first wrote", "first returns", "second wrote"]);
  expect(await active.context.users.count()).toBe(2);
});

test("writing to two databases in one invocation is reported", async () => {
  const other = await activateDatabaseService(database, {
    connection: { entry: "other", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect: (path) => new NodeSqliteDialect(path),
  });
  await other.createSchema();
  const reports: string[] = [];
  try {
    await runDatabaseInvocation(
      new Map([
        ["main", active],
        ["other", other],
      ]) as never,
      { report: (report) => reports.push(report.code) },
      async (invocation) => {
        await (invocation.database("main") as Db).users.insert({ data: { email: "m@x" } });
        await (invocation.database("other") as Db).users.insert({ data: { email: "o@x" } });
      },
    );
    expect(reports).toEqual(["RELKIT_DB_CROSS_DATABASE"]);
    expect(await other.context.users.count()).toBe(1);
  } finally {
    await other.close();
  }
});
