/**
 * Conformance of the Labs capabilities of `relkit/database` on Postgres for one runtime: run it with
 * `bun` and with `node --experimental-strip-types` on Node 22 and Node 24, against
 * `RELKIT_TEST_POSTGRES_URL` or a container (`RELKIT_TEST_DOCKER=1`). It imports the built packages.
 * Views: a generated migration creates a database view and a materialized view from their queries;
 * a virtual entity, the view and the materialized view return their rows, the materialized view
 * changes only after `refresh`, and no view has a write method.
 */
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { defineDatabase, defineEntity, defineView, sql } from "relkit/database";
import { openMigrations } from "relkit/database/migrations";
import { activateDatabaseService } from "relkit/database/server";
import { acquirePostgres } from "../postgres-harness.ts";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;
const Order = defineEntity("Order", (t) => ({
  id: t.id(),
  customerId: t.string(),
  amount: t.float(),
}));
const CustomerTotal = defineView(
  "CustomerTotal",
  (t) => ({ customerId: t.string(), total: t.float() }),
  {
    query: sql`select customer_id, sum(amount) as total from orders group by customer_id`,
    reads: [Order],
  },
);
const BigOrder = defineView(
  "BigOrder",
  (t) => ({ id: t.integer().primary(), customerId: t.string(), amount: t.float() }),
  {
    query: sql`select id, customer_id, amount from orders where amount >= 100`,
    view: true,
    reads: [Order],
  },
);
const DailyCount = defineView(
  "DailyCount",
  (t) => ({ customerId: t.string().primary(), orders: t.integer() }),
  {
    query: sql`select customer_id, count(*)::int as orders from orders group by customer_id`,
    view: { materialized: true },
    reads: [Order],
  },
);
const service = defineDatabase({
  entities: { orders: Order, totals: CustomerTotal, bigOrders: BigOrder, counts: DailyCount },
});
const postgresDriver = () => import("@relkit/postgres/database");

const database = await acquirePostgres();
assert.ok(database, "Set RELKIT_TEST_POSTGRES_URL or RELKIT_TEST_DOCKER=1");
const base = join(import.meta.dirname, "../../.relkit");
await mkdir(base, { recursive: true });
const folder = await mkdtemp(join(base, "labs-"));
const connection = { entry: "default", adapterId: "postgres", url: database.url };
try {
  const migrations = await openMigrations(service, { connection, postgresDriver, folder });
  const created = await migrations.create({ name: "views" });
  const source = await readFile(join(folder, created.file!), "utf8");
  assert.match(source, /create view "big_orders"/iu);
  assert.match(source, /create materialized view "daily_counts"/iu);
  assert.doesNotMatch(source, /customer_totals/u, "a virtual entity has no database object");
  assert.equal((await migrations.up()).length, 1);
  await migrations.close();
  const active = await activateDatabaseService(service, { connection, postgresDriver });
  try {
    const db = active.context;
    await db.orders.insertMany({
      data: [
        { customerId: "a", amount: 40 },
        { customerId: "a", amount: 160 },
        { customerId: "b", amount: 10 },
      ],
    });
    assert.deepEqual(await db.totals.findMany({ orderBy: { customerId: "asc" } }), [
      { customerId: "a", total: 200 },
      { customerId: "b", total: 10 },
    ]);
    assert.equal((await db.bigOrders.findOneOrFail({ where: { customerId: "a" } })).amount, 160);
    assert.equal(await db.counts.count(), 0, "a materialized view keeps its rows until refresh");
    await db.counts.refresh();
    assert.deepEqual(await db.counts.findOne({ where: { customerId: "a" } }), {
      customerId: "a",
      orders: 2,
    });
    for (const view of [db.totals, db.bigOrders, db.counts])
      assert.equal("insert" in view || "updateMany" in view || "delete" in view, false);
    console.log(`views: pass on ${runtime}`);
  } finally {
    await active.close();
  }
} finally {
  await rm(folder, { recursive: true, force: true });
  await database.close();
}
