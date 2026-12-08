/**
 * Read replicas (Labs) without a replica server: a read function's writes, `transaction` and
 * `query` fail with `RELKIT_DB_READ_ONLY` before any statement, in types and at run time; its reads
 * record `relkit.database.target` and the reason; `replicas` on `sqlite()` fails to type-check and
 * to open; and the causal token round-trips through a response header and a cookie. The lag tests
 * against real replicas are in the Postgres, MySQL and MongoDB suites.
 */
import { expect, test } from "vitest";
import { activateDatabaseService } from "../../src/database/activate-database.js";
import { runDatabaseInvocation } from "../../src/database/database-invocation.js";
import {
  CAUSAL_HEADER,
  formatCausalToken,
  parseCausalToken,
  requestCausalPositions,
  withCausalToken,
} from "../../src/database/causal-token.js";
import { sql, sqlite } from "../../src/database/index.js";
import type { Database } from "../../src/database/index.js";
import type { ReadOnlyDatabase } from "../../src/functions/function-context.types.js";
import { database, openMemory } from "./fixtures.js";
import { openTraced, traced } from "./telemetry-harness.js";

type Db = Database<typeof database>;

test("a read function rejects writes at run time and leaves the database untouched", async () => {
  const active = await openMemory();
  try {
    const services = new Map([["main", active]]);
    const read = <Value>(run: (db: Db) => Promise<Value>) =>
      runDatabaseInvocation(services as never, { routing: { access: "read" } }, (invocation) =>
        run(invocation.database("main") as Db),
      );
    await expect(read((db) => db.users.insert({ data: { email: "a@x" } }))).rejects.toThrow(
      "RELKIT_DB_READ_ONLY",
    );
    await expect(read((db) => db.users.deleteMany({ where: {} }))).rejects.toThrow(
      "RELKIT_DB_READ_ONLY",
    );
    await expect(read((db) => db.transaction(async () => 1))).rejects.toThrow(
      "RELKIT_DB_READ_ONLY",
    );
    await expect(read((db) => db.query(sql`select 1`))).rejects.toThrow("RELKIT_DB_READ_ONLY");
    expect(await read((db) => db.users.count())).toBe(0);
    expect(await active.context.users.count()).toBe(0);
  } finally {
    await active.close();
  }
});

test("the context of a read function has no write method in its type", () => {
  const check = (db: ReadOnlyDatabase<Db>) => {
    void db.users.findMany();
    // @ts-expect-error -- a read function cannot insert.
    void db.users.insert;
    // @ts-expect-error -- nor run SQL that may write.
    void db.query;
    void db.withFilters({}).users.count();
    // @ts-expect-error -- withFilters keeps the context read-only.
    void db.withFilters({}).users.update;
  };
  expect(typeof check).toBe("function");
});

test("each read records its target and the reason", async () => {
  const active = await openTraced();
  try {
    const services = new Map([["main", active]]);
    const { spans } = await traced(async () => {
      await runDatabaseInvocation(
        services as never,
        { routing: { access: "read" } },
        (invocation) => (invocation.database("main") as Db).users.count(),
      );
    });
    const count = spans.find((span) => span.name === "relkit.database.count");
    expect(count?.attributes).toMatchObject({
      "relkit.database.target": "primary",
      "relkit.database.target_reason": "no-replica",
    });
  } finally {
    await active.close();
  }
});

test("replicas on a sqlite() entry fail to type-check and to open", async () => {
  // @ts-expect-error -- SQLite has no replicas.
  expect(() => sqlite({ path: ":memory:", replicas: ["file:other.db"] })).toThrow();
  await expect(
    activateDatabaseService(database, {
      connection: { entry: "default", adapterId: "sqlite", path: ":memory:", replicas: ["x"] },
      sqliteDialect: async (path) => new (await import("@mikro-orm/sql")).NodeSqliteDialect(path),
    }),
  ).rejects.toThrow("sqlite(), which has no replicas");
});

test("the causal token round-trips through the header and the cookie", async () => {
  const positions = { default: "0/16B6C50", reports: "3E11FA47-71CA-11E1-9E33-C80AA9429562:1-5" };
  const token = formatCausalToken(positions);
  expect(parseCausalToken(token)).toEqual(positions);
  expect(parseCausalToken("v1.not-json")).toEqual({});
  expect(parseCausalToken("v2.x")).toEqual({});
  const request = new Request("https://app.test/orders");
  const response = withCausalToken(new Response("ok"), positions, request);
  expect(response.headers.get(CAUSAL_HEADER)).toBe(token);
  const cookie = response.headers.get("set-cookie") ?? "";
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("Secure");
  const next = new Request("https://app.test/orders", {
    headers: { cookie: cookie.split(";")[0]! },
  });
  expect(requestCausalPositions(next)).toEqual(positions);
  expect(await response.text()).toBe("ok");
});

test('defineFunction with database: "read" types a read-only context and marks the descriptor', async () => {
  const { defineFunction } = await import("../../src/functions/index.js");
  const { z } = await import("../../src/schema/index.js");
  const reader = defineFunction({
    id: "users.count-read",
    database: "read",
    consistency: "eventual",
    input: z.object({}),
    output: z.number(),
    dependencies: { databases: { main: database } },
    handler: async (_input, context) => {
      // @ts-expect-error -- a read function's databases have no write method.
      void context.databases.main.users.insert;
      return context.databases.main.users.count();
    },
  });
  expect(reader).toMatchObject({ database: "read", consistency: "eventual" });
  expect(() =>
    defineFunction({
      id: "users.bad",
      consistency: "eventual",
      input: z.object({}),
      output: z.number(),
      handler: async () => 1,
    }),
  ).toThrow('consistency needs database: "read"');
});
