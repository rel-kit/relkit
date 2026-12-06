/**
 * `relkit/database` services in tests: a test database of the entry's kind with every table, an
 * embedded Postgres (PGlite) for a `postgres()` entry with a Postgres enum and a vector column,
 * in-memory SQLite for `sqlite()`, two tests that never see each other's rows, and a test
 * application that opens the service with nothing installed by the application.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineApp, defineEnv } from "relkit/config";
import { sql, sqlite } from "relkit/database";
import { createTestApplication } from "../../src/application.js";
import { createTestDatabase } from "../../src/test-database.js";
import { addItem, database } from "../fixtures/relkit-database-resource.js";

type Items = {
  items: { insert(args: object): Promise<object>; count(args: object): Promise<number> };
};

test("postgres(): an embedded Postgres with a native enum and a vector column", async () => {
  const active = await createTestDatabase(database, { kind: "postgres" });
  try {
    const context = active.context as unknown as Items & {
      query(statement: unknown): Promise<any[]>;
    };
    await context.items.insert({ data: { title: "a", status: "open" } });
    await expect(context.items.insert({ data: { title: "b", status: "nope" } })).rejects.toThrow();
    await context.query(sql`alter table items add column embedding vector(3)`);
    await context.query(
      sql`update items set embedding = ${"[1,0,0]"}::vector where title = ${"a"}`,
    );
    const nearest = await context.query(
      sql`select title from items order by embedding <-> ${"[0.9,0.1,0]"}::vector limit 1`,
    );
    expect(nearest.map((row) => row.title)).toEqual(["a"]);
    const version = await context.query(sql`select version() as version`);
    expect(String(version[0].version)).toContain("PostgreSQL");
  } finally {
    await active.close();
  }
}, 60_000);

test("two test databases never see each other's rows", async () => {
  const first = await createTestDatabase(database);
  const second = await createTestDatabase(database);
  try {
    await (first.context as unknown as Items).items.insert({
      data: { title: "x", status: "open" },
    });
    expect(await (first.context as unknown as Items).items.count({})).toBe(1);
    expect(await (second.context as unknown as Items).items.count({})).toBe(0);
  } finally {
    await first.close();
    await second.close();
  }
});

let root: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "relkit-testing-database-"));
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

test("a test application opens its relkit/database service, one fresh database per application", async () => {
  const app = defineApp({ env: defineEnv({}), database: { default: sqlite() } });
  const first = await createTestApplication(app, { projectRoot: root });
  const second = await createTestApplication(app, { projectRoot: root });
  try {
    expect(await first.runtime.invoke(addItem, { title: "one" })).toEqual({ count: 1 });
    expect(await first.runtime.invoke(addItem, { title: "two" })).toEqual({ count: 2 });
    expect(await second.runtime.invoke(addItem, { title: "other" })).toEqual({ count: 1 });
  } finally {
    await first.close();
    await second.close();
  }
}, 60_000);
