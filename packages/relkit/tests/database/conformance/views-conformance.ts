/**
 * Views by kind on SQLite for one Tier 1 runtime, on that runtime's own SQLite driver: run it with
 * `bun` on Bun and with `node --experimental-strip-types` on Node 22 and Node 24. It imports the
 * built package. A generated migration creates the schema, as in an application. Each kind runs on
 * its own database file and reports pass or fail by itself; the script exits with 1 when one fails.
 * SQLite has no materialized views: that section checks the service and its migrations refuse one
 * with `RELKIT_DB_VIEW_DIALECT`. The folders are made inside the package, so `relkit` resolves from
 * the workspace and not from a global cache.
 */
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { defineDatabase, defineEntity, defineView, sql } from "relkit/database";
import { openMigrations } from "relkit/database/server";
import { activateDatabaseService } from "relkit/database/server";

const bun = typeof (process.versions as { bun?: string }).bun === "string";
const runtime = bun
  ? `bun ${(process.versions as { bun?: string }).bun}`
  : `node ${process.versions.node}`;
const { sqliteDialect } = (await import(
  bun ? "relkit/runtime/bun/sqlite" : "relkit/runtime/node/sqlite"
)) as { sqliteDialect: (path: string) => object };
type Service = Parameters<typeof activateDatabaseService>[0];

const Order = defineEntity("Order", (t) => ({
  id: t.id(),
  customerId: t.string(),
  amount: t.float(),
}));
const orderRows = [
  { customerId: "a", amount: 40 },
  { customerId: "a", amount: 160 },
  { customerId: "b", amount: 10 },
];

const failed: string[] = [];
await section("views: virtual", virtualView);
await section("views: view", databaseView);
await section("views: materialized is refused", materializedView);
if (failed.length > 0) {
  console.log(`SQLite views failed on ${runtime}: ${failed.join(", ")}`);
  process.exit(1);
}
console.log(`SQLite views passed on ${runtime}`);

/** Runs one kind in a fresh folder and reports its result. */
async function section(name: string, run: (folder: string) => Promise<void>): Promise<void> {
  const base = join(import.meta.dirname, "../../../.relkit");
  await mkdir(base, { recursive: true });
  const folder = await mkdtemp(join(base, "views-"));
  try {
    await run(folder);
    console.log(`${name}: pass on ${runtime}`);
  } catch (error) {
    failed.push(name);
    const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    console.log(`${name}: FAIL on ${runtime}: ${text.split("\n").slice(0, 4).join(" | ")}`);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** Creates the service's schema with a generated migration, then opens it. */
async function migrated<S extends Service>(service: S, folder: string) {
  const connection = { entry: "default", adapterId: "sqlite", path: join(folder, "app.sqlite") };
  const migrations = await openMigrations(service, {
    connection,
    sqliteDialect,
    folder: join(folder, "migrations"),
  });
  await migrations.create({ name: "views" });
  await migrations.up();
  await migrations.close();
  return activateDatabaseService(service, { connection, sqliteDialect });
}

/** A virtual entity runs its query as a subquery and has no database object. */
async function virtualView(folder: string): Promise<void> {
  const CustomerTotal = defineView(
    "CustomerTotal",
    (t) => ({ customerId: t.string(), total: t.float() }),
    {
      query: sql`select customer_id, sum(amount) as total from orders group by customer_id`,
      reads: [Order],
    },
  );
  const active = await migrated(
    defineDatabase({ entities: { orders: Order, totals: CustomerTotal } }),
    folder,
  );
  try {
    await active.context.orders.insertMany({ data: orderRows });
    assert.deepEqual(await active.context.totals.findMany({ orderBy: { customerId: "asc" } }), [
      { customerId: "a", total: 200 },
      { customerId: "b", total: 10 },
    ]);
    assert.equal("insert" in active.context.totals, false);
  } finally {
    await active.close();
  }
}

/** A database view is created by the migration and read like an entity. */
async function databaseView(folder: string): Promise<void> {
  const BigOrder = defineView(
    "BigOrder",
    (t) => ({ id: t.integer().primary(), customerId: t.string(), amount: t.float() }),
    {
      query: sql`select id, customer_id, amount from orders where amount >= 100`,
      kind: "view",
      reads: [Order],
    },
  );
  const active = await migrated(
    defineDatabase({ entities: { orders: Order, bigOrders: BigOrder } }),
    folder,
  );
  try {
    await active.context.orders.insertMany({ data: orderRows });
    const big = await active.context.bigOrders.findOneOrFail({ where: { customerId: "a" } });
    assert.equal(big.amount, 160);
    assert.equal(await active.context.bigOrders.count(), 1);
  } finally {
    await active.close();
  }
}

/** SQLite has no materialized views: opening the service and its migrations refuse one. */
async function materializedView(folder: string): Promise<void> {
  const DailyCount = defineView(
    "DailyCount",
    (t) => ({ customerId: t.string().primary(), orders: t.integer() }),
    {
      query: sql`select customer_id, count(*) as orders from orders group by customer_id`,
      kind: "materialized",
      reads: [Order],
    },
  );
  const service = defineDatabase({ entities: { orders: Order, counts: DailyCount } });
  await assert.rejects(migrated(service, folder), { code: "RELKIT_DB_VIEW_DIALECT" });
  const connection = { entry: "default", adapterId: "sqlite", path: join(folder, "app.sqlite") };
  await assert.rejects(activateDatabaseService(service, { connection, sqliteDialect }), {
    code: "RELKIT_DB_VIEW_DIALECT",
    message: /^View DailyCount is materialized/u,
  });
}
