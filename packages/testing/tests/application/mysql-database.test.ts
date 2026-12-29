/**
 * MySQL test databases: a `mysql()` entry gets a fresh, uniquely named database on the server of
 * `MYSQL_URL`, dropped after the test, so the developer's own database is untouched and two runs at
 * once do not collide; a test application opens it as a generated project's test does; without a
 * reachable server the failure is `RELKIT_TEST_DATABASE_UNAVAILABLE` and names the variable and the
 * two commands. The live cases need `RELKIT_TEST_MYSQL_URL`.
 */
import { failureOf } from "relkit/diagnostics/failure";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mysql } from "@relkit/mysql";
import { defineApp, defineEnv } from "relkit/config";
import { sql } from "relkit/database";
import { createTestApplication } from "../../src/application.js";
import { createTestDatabase } from "../../src/test-database.js";
import { addItem, database } from "../fixtures/relkit-database-resource.js";

type Context = {
  items: { insert(args: object): Promise<object>; count(args: object): Promise<number> };
  query(statement: unknown): Promise<Record<string, unknown>[]>;
};
const server = process.env["RELKIT_TEST_MYSQL_URL"];

test("an unreachable server or a missing URL is RELKIT_TEST_DATABASE_UNAVAILABLE with the two commands", async () => {
  for (const url of ["", "mysql://root:x@127.0.0.1:1/app"]) {
    const failure = await createTestDatabase(database, { kind: "mysql", url }).then(
      () => undefined,
      (error: Error & { code?: string }) => error,
    );
    expect(failure?.code).toBe("RELKIT_TEST_DATABASE_UNAVAILABLE");
    expect(failure?.message).toContain("MYSQL_URL");
    expect(failureOf(failure)?.fix?.text).toContain(
      "`relkit docker` and `docker compose up -d --wait`",
    );
  }
}, 30_000);

describe.skipIf(server === undefined)("on a live MySQL server", () => {
  /** The test databases on the server. */
  const testDatabases = async (context: Context) =>
    (await context.query(sql`show databases like 'relkit\\_test\\_%'`)).length;

  test("a fresh database per test, dropped after it; the developer's database is untouched", async () => {
    // The developer's database, as the compose service holds it.
    const own = new URL(server!);
    own.pathname = "/relkit_developer";
    const admin = await createTestDatabase(database, { kind: "mysql", url: server! });
    const adminContext = admin.context as unknown as Context;
    await adminContext.query(sql`create database if not exists relkit_developer`);
    await adminContext.query(
      sql`create table if not exists relkit_developer.notes (id int primary key)`,
    );
    await adminContext.query(sql`insert ignore into relkit_developer.notes values (1)`);
    const before = await testDatabases(adminContext);
    const [first, second] = await Promise.all([
      createTestDatabase(database, { kind: "mysql", url: own.toString() }),
      createTestDatabase(database, { kind: "mysql", url: own.toString() }),
    ]);
    try {
      expect(await testDatabases(adminContext)).toBe(before + 2);
      await (first.context as unknown as Context).items.insert({
        data: { title: "a", status: "open" },
      });
      expect(await (first.context as unknown as Context).items.count({})).toBe(1);
      expect(await (second.context as unknown as Context).items.count({})).toBe(0);
    } finally {
      await first.close();
      await second.close();
    }
    expect(await testDatabases(adminContext)).toBe(before);
    const notes = await adminContext.query(sql`select id from relkit_developer.notes`);
    const tables = await adminContext.query(
      sql`select table_name from information_schema.tables where table_schema = 'relkit_developer'`,
    );
    expect(notes).toEqual([{ id: 1 }]);
    expect(tables.map((row) => Object.values(row)[0])).toEqual(["notes"]);
    await adminContext.query(sql`drop database relkit_developer`);
    await admin.close();
  }, 120_000);

  let root: string;
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "relkit-testing-mysql-"));
    const resource = new URL("../fixtures/relkit-database-resource.ts", import.meta.url).href;
    await mkdir(join(root, "src/services/database"), { recursive: true });
    await writeFile(
      join(root, "src/services/database/service.ts"),
      `export { database } from ${JSON.stringify(resource)};`,
    );
    await mkdir(join(root, "src/routes/health"), { recursive: true });
    await writeFile(
      join(root, "src/routes/health/route.ts"),
      `export { route as ALL } from ${JSON.stringify(resource)};`,
    );
  });
  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  test("a test application on a mysql() entry, as a generated project's test", async () => {
    const previous = process.env["MYSQL_URL"];
    process.env["MYSQL_URL"] = server!;
    const app = defineApp({ env: defineEnv({}), database: { default: mysql() } });
    try {
      const test = await createTestApplication(app, { projectRoot: root });
      try {
        expect(await test.runtime.invoke(addItem, { title: "one" })).toEqual({ count: 1 });
        expect(await test.runtime.invoke(addItem, { title: "two" })).toEqual({ count: 2 });
      } finally {
        await test.close();
      }
    } finally {
      if (previous === undefined) delete process.env["MYSQL_URL"];
      else process.env["MYSQL_URL"] = previous;
    }
  }, 120_000);
});
