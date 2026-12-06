/**
 * The database service of `relkit/database` on a `postgres()` entry: the selection rule reads the
 * entry and its `pool.max`, the pool bounds the service's connections while the jobs role keeps its
 * own settings, and `update` is one `update … returning` statement.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { defineApp, defineEnv } from "relkit/config";
import { defineDatabase, defineEntity, sql } from "relkit/database";
import { activateDatabaseService, databaseEntryConnection } from "relkit/database/server";
import { postgres } from "../src/index.js";
import { acquirePostgres, postgresAvailable } from "./postgres-harness.js";

const Account = defineEntity("Account", (t) => ({
  id: t.id(),
  email: t.string().unique(),
  plan: t.string().default("free"),
}));
const service = defineDatabase({ entities: { accounts: Account } });

test("the selection rule reads the entry, its URL and its pool size", () => {
  const app = defineApp({
    env: defineEnv({}),
    database: { default: postgres({ pool: { max: 2 } }), reports: postgres() },
  });
  const values = {
    DATABASE_URL: "postgres://u:p@localhost:5432/a",
    REPORTS_DATABASE_URL: "postgres://u:p@localhost:5432/b",
  };
  expect(databaseEntryConnection(app, undefined, values)).toMatchObject({
    entry: "default",
    adapterId: "postgres",
    poolMax: 2,
    url: values.DATABASE_URL,
  });
  expect(databaseEntryConnection(app, "reports", values)).toEqual({
    entry: "reports",
    tablePrefix: "relkit",
    adapterId: "postgres",
    url: values.REPORTS_DATABASE_URL,
  });
  // The jobs and events roles keep their own settings; only the database service gets the pool.
  const roles = postgres({ pool: { max: 2 } }).roles as readonly {
    readonly behavior: { readonly value: object };
  }[];
  expect(roles).toHaveLength(2);
  expect(roles.every((role) => !("pool" in role.behavior.value))).toBe(true);
  expect(() => postgres({ pool: { max: 0 } })).toThrow("pool max");
});

describe.skipIf(!postgresAvailable)("database service on Postgres", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  test("pool max bounds the connections and update is one statement", async () => {
    const database = (await acquirePostgres())!;
    cleanups.push(database.close);
    const active = await activateDatabaseService(service, {
      connection: { entry: "default", adapterId: "postgres", url: database.url, poolMax: 2 },
      postgresDriver: () => import("../src/database/index.js"),
    });
    cleanups.push(active.close);
    await active.createSchema();
    const db = active.context;
    const row = await db.accounts.insert({ data: { email: "a@x" } });
    // Five transactions that each hold a connection; the pool lets two run at once.
    await Promise.all(
      Array.from({ length: 5 }, () =>
        active.orm.em
          .fork()
          .transactional((em) =>
            em
              .getConnection()
              .execute("select pg_sleep(0.2)", [], "all", em.getTransactionContext()),
          ),
      ),
    );
    const [{ count }] = (await database.query(
      "select count(*)::int as count from pg_stat_activity where datname = current_database() and backend_type = 'client backend' and pid <> pg_backend_pid()",
    )) as readonly { count: number }[];
    expect(count).toBeLessThanOrEqual(2);
    const connection = active.orm.em.getConnection();
    const statements: string[] = [];
    const execute = connection.execute.bind(connection);
    connection.execute = ((query: string | object, ...rest: never[]) => {
      statements.push(
        typeof query === "string" ? query : String((query as { sql?: string }).sql ?? query),
      );
      return execute(query as never, ...rest);
    }) as typeof connection.execute;
    const updated = await db.accounts.update({ where: { id: row.id }, data: { plan: "pro" } });
    connection.execute = execute;
    expect(updated).toEqual({ id: row.id, email: "a@x", plan: "pro" });
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatch(/^update .* returning /);
    // Two concurrent upserts of one key leave one row and neither fails.
    const args = { where: { email: "c@x" }, create: { email: "c@x" }, update: { plan: "team" } };
    await Promise.all([
      db.accounts.upsert(args),
      db.accounts.upsert(args),
      db.accounts.upsert(args),
    ]);
    expect(await db.accounts.count({ where: { email: "c@x" } })).toBe(1);
    // RelKit builds the text with `?` placeholders; MikroORM binds them as Postgres parameters.
    const evil = "c@x' or '1'='1";
    expect(
      await db.query(sql`select count(*)::int as n from accounts where email = ${evil}`),
    ).toEqual([{ n: 0 }]);
    // A page and its total on Postgres: 2 rows exist, so page 2 of 1 row is the last.
    const page = await db.accounts.findMany({ orderBy: { id: "asc" }, page: 2, perPage: 1 });
    expect([page.rows.length, page.total, page.lastPage, page.nextPage]).toEqual([1, 2, 2, null]);
    const past = await db.accounts.findMany({ page: 3, perPage: 1 });
    expect([past.rows.length, past.total, past.nextPage]).toEqual([0, 2, null]);
  });
});
