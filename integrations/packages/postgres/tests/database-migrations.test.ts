/**
 * Migrations of a `relkit/database` service on Postgres beside RelKit's own tables: a migration
 * generated on a database that holds the jobs and events tables (`relkit_*`) and an old Drizzle log
 * creates, changes and drops none of them, and two `up` runs started together apply each migration
 * once under RelKit's advisory lock.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { defineDatabase, defineEntity } from "relkit/database";
import { openMigrations } from "relkit/database/migrations";
import { postgresBackendSql } from "../src/schema.js";
import { acquirePostgres, postgresAvailable } from "./postgres-harness.js";

const Order = defineEntity("Order", (t) => ({ id: t.id(), number: t.string().unique() }));
const service = defineDatabase({ entities: { orders: Order } });

describe.skipIf(!postgresAvailable)("migrations beside RelKit's tables", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  /** Opens a fresh database and a migration folder inside the package, so `relkit` resolves. */
  const setup = async (tablePrefix?: string) => {
    const database = (await acquirePostgres())!;
    cleanups.push(database.close);
    const base = join(import.meta.dir, "../.relkit");
    await mkdir(base, { recursive: true });
    const folder = await mkdtemp(join(base, "migrations-"));
    cleanups.push(() => rm(folder, { recursive: true, force: true }));
    const open = () =>
      openMigrations(service, {
        connection: {
          entry: "default",
          adapterId: "postgres",
          url: database.url,
          ...(tablePrefix === undefined ? {} : { tablePrefix }),
        },
        postgresDriver: () => import("../src/database/index.js"),
        folder,
      });
    return { database, folder, open };
  };

  test("a generated migration leaves relkit_* tables and the Drizzle log alone", async () => {
    const { database, folder, open } = await setup();
    for (const statement of postgresBackendSql({})) await database.query(statement);
    await database.query("create schema drizzle");
    await database.query(
      'create table drizzle."__drizzle_migrations" (id serial primary key, hash text not null, created_at bigint)',
    );
    const tables = async () =>
      (
        await database.query(
          "select table_schema || '.' || table_name as name from information_schema.tables where table_schema in ('public', 'drizzle') order by 1",
        )
      ).map((row) => row.name);
    const before = await tables();
    expect(before.some((name) => String(name).startsWith("public.relkit_"))).toBe(true);
    const migrations = await open();
    try {
      const created = await migrations.create({ name: "orders" });
      const source = await readFile(join(folder, created.file!), "utf8");
      expect(source).toContain('create table "orders"');
      expect(source).not.toMatch(/relkit_|drizzle/i);
      expect(await migrations.up()).toHaveLength(1);
      expect(await tables()).toEqual(
        [...before, "public.mikro_orm_migrations", "public.orders"].sort(),
      );
      // The database now matches the entities: nothing to write.
      expect(await migrations.create()).toEqual({ statements: 0 });
    } finally {
      await migrations.close();
    }
  }, 60_000);

  test("an entry's own table prefix is left alone too", async () => {
    const { database, open } = await setup("acme");
    for (const statement of postgresBackendSql({ tablePrefix: "acme" }))
      await database.query(statement);
    const migrations = await open();
    try {
      await migrations.create({ name: "orders" });
      await migrations.up();
      const left = await database.query(
        "select count(*)::int as n from information_schema.tables where table_name like 'acme\\_%'",
      );
      expect(left[0]!.n).toBeGreaterThan(0);
    } finally {
      await migrations.close();
    }
  }, 60_000);

  test("two up runs started together apply each migration once", async () => {
    const { database, open } = await setup();
    const author = await open();
    await author.create({ name: "orders" });
    await author.close();
    const [first, second] = await Promise.all([open(), open()]);
    try {
      const applied = await Promise.all([first.up(), second.up()]);
      expect(applied.map((names) => names.length).sort()).toEqual([0, 1]);
      expect(await database.query("select count(*)::int as n from mikro_orm_migrations")).toEqual([
        { n: 1 },
      ]);
    } finally {
      await Promise.all([first.close(), second.close()]);
    }
  }, 60_000);
});
