/**
 * Migrations of a `relkit/database` service on MySQL: two `up` runs started together apply each
 * migration once under RelKit's `get_lock`, and the lock is released after the run.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { defineDatabase, defineEntity } from "relkit/database";
import { openMigrations } from "relkit/database/migrations";
import { acquireMysql, mysqlAvailable } from "./mysql-harness.js";

const Order = defineEntity("Order", (t) => ({ id: t.id(), number: t.string().unique() }));
const service = defineDatabase({ entities: { orders: Order } });

describe.skipIf(!mysqlAvailable)("migrations on MySQL", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  test("two up runs started together apply each migration once", async () => {
    const database = (await acquireMysql())!;
    cleanups.push(database.close);
    const base = join(import.meta.dir, "../.relkit");
    await mkdir(base, { recursive: true });
    const folder = await mkdtemp(join(base, "migrations-"));
    cleanups.push(() => rm(folder, { recursive: true, force: true }));
    const open = () =>
      openMigrations(service, {
        connection: { entry: "default", adapterId: "mysql", url: database.url },
        mysqlDriver: () => import("../src/database/index.js"),
        folder,
      });
    const author = await open();
    await author.create({ name: "orders" });
    await author.close();
    const [first, second] = await Promise.all([open(), open()]);
    try {
      const applied = await Promise.all([first.up(), second.up()]);
      expect(applied.map((names) => names.length).sort()).toEqual([0, 1]);
      expect(await database.query("select count(*) as n from mikro_orm_migrations")).toEqual([
        { n: 1 },
      ]);
      expect(await database.query("select is_free_lock('relkit.migrations') as free")).toEqual([
        { free: 1 },
      ]);
    } finally {
      await Promise.all([first.close(), second.close()]);
    }
  }, 60_000);
});
