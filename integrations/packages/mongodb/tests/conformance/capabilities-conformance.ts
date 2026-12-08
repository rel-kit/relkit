/**
 * The database capabilities on MongoDB for one runtime: filters, views by kind, and hooks with the
 * audit trail. Run it with `bun` and with `node --experimental-strip-types` on Node 22 and Node 24,
 * against the replica set of `RELKIT_TEST_MONGO_URL`. It imports the built packages. Each section
 * runs on its own database and reports pass or fail by itself, so one failing capability does not
 * hide the others; the script exits with 1 when a section fails.
 */
import { strict as assert } from "node:assert";
import { defineDatabase, defineView, sql } from "relkit/database";
import { openMigrations } from "relkit/database/migrations";
import { activateDatabaseService, runDatabaseInvocation } from "relkit/database/server";
import { acquireMongo, type TestMongo } from "../mongo-harness.ts";
import { Account, Order, Organization, Project, Task, orderRows } from "./capabilities-entities.ts";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;
const mongoDriver = () => import("@relkit/mongodb/database");
type Service = Parameters<typeof activateDatabaseService>[0];
type Rows = { [method: string]: (...args: any[]) => Promise<any> };

const failed: string[] = [];
await section("filters", filters);
await section("filters: relation load", filteredRelation);
await section("views: virtual", virtualView);
await section("views: view", databaseView);
await section("views: materialized", materializedView);
await section("hooks and audit", hooksAndAudit);
if (failed.length > 0) {
  console.log(`MongoDB capabilities failed on ${runtime}: ${failed.join(", ")}`);
  process.exit(1);
}
console.log(`MongoDB capabilities passed on ${runtime}`);

/** Runs one capability on a fresh database and reports its result. */
async function section(name: string, run: (database: TestMongo) => Promise<void>): Promise<void> {
  const database = await acquireMongo();
  assert.ok(database, "Set RELKIT_TEST_MONGO_URL to a replica set");
  try {
    await run(database);
    console.log(`${name}: pass on ${runtime}`);
  } catch (error) {
    failed.push(name);
    const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    console.log(`${name}: FAIL on ${runtime}: ${text.split("\n").slice(0, 4).join(" | ")}`);
  } finally {
    await database.close();
  }
}

/** Creates the service's collections and indexes, then opens it. */
async function migrated(service: Service, database: TestMongo) {
  const connection = { entry: "default", adapterId: "mongo", url: database.url };
  const migrations = await openMigrations(service, { connection, mongoDriver, list: [] });
  await migrations.up();
  await migrations.close();
  return activateDatabaseService(service, { connection, mongoDriver });
}

/** A tenant filter on reads, counts, pages and writes; it fails closed without params. */
async function filters(database: TestMongo): Promise<void> {
  const active = await migrated(defineDatabase({ entities: { tasks: Task } }), database);
  try {
    const all = active.context.withFilters({ tenant: false, live: false });
    await all.tasks.insertMany({
      data: [
        { tenantId: "a", name: "a-live" },
        { tenantId: "a", name: "a-archived", archived: true },
        { tenantId: "b", name: "b-live" },
      ],
    });
    const tenant = active.context.withFilters({ tenant: { tenantId: "a" } });
    assert.deepEqual(
      (await tenant.tasks.findMany()).map((row) => row.name),
      ["a-live"],
    );
    assert.equal(await tenant.tasks.count(), 1);
    assert.equal((await tenant.tasks.findMany({ page: 1 })).total, 1);
    const other = await all.tasks.findOneOrFail({ where: { name: "b-live" } });
    assert.equal(await tenant.tasks.update({ where: { id: other.id }, data: { name: "x" } }), null);
    assert.equal(await tenant.tasks.deleteMany({ where: {} }), 1);
    assert.equal(await all.tasks.count(), 2);
    await assert.rejects(active.context.tasks.findMany(), /RELKIT_DB_FILTER_PARAMS/u);
  } finally {
    await active.close();
  }
}

/** A filter of the related entity applies when a relation is loaded. */
async function filteredRelation(database: TestMongo): Promise<void> {
  const service = defineDatabase({ entities: { organizations: Organization, projects: Project } });
  const active = await migrated(service, database);
  try {
    const all = active.context.withFilters({ tenant: false, live: false });
    const org = await all.organizations.insert({ data: { name: "Acme" } });
    await all.projects.insertMany({
      data: [
        { tenantId: "a", name: "a-live", organization: org.id },
        { tenantId: "a", name: "a-archived", archived: true, organization: org.id },
        { tenantId: "b", name: "b-live", organization: org.id },
      ],
    });
    const tenant = active.context.withFilters({ tenant: { tenantId: "a" } });
    const loaded = await tenant.organizations.findOneOrFail({
      where: { id: org.id },
      populate: ["projects"],
    });
    assert.deepEqual(
      loaded.projects.map((row) => row.name),
      ["a-live"],
    );
  } finally {
    await active.close();
  }
}

/** A virtual entity runs its query on each read. `defineView` takes SQL text only. */
async function virtualView(database: TestMongo): Promise<void> {
  const CustomerTotal = defineView(
    "CustomerTotal",
    (t) => ({ id: t.id("objectId"), customerId: t.string(), total: t.float() }),
    {
      query: sql`select customer_id, sum(amount) as total from orders group by customer_id`,
      reads: [Order],
    },
  );
  const active = await migrated(
    defineDatabase({ entities: { orders: Order, totals: CustomerTotal } }),
    database,
  );
  try {
    await active.context.orders.insertMany({ data: orderRows });
    assert.deepEqual(await active.context.totals.findMany({ orderBy: { customerId: "asc" } }), [
      { customerId: "a", total: 200 },
      { customerId: "b", total: 10 },
    ]);
  } finally {
    await active.close();
  }
}

/** A database view is created by the migration and read like an entity. */
async function databaseView(database: TestMongo): Promise<void> {
  const BigOrder = defineView(
    "BigOrder",
    (t) => ({ id: t.id("objectId"), customerId: t.string(), amount: t.float() }),
    {
      query: sql`select id, customer_id, amount from orders where amount >= 100`,
      kind: "view",
      reads: [Order],
    },
  );
  const active = await migrated(
    defineDatabase({ entities: { orders: Order, bigOrders: BigOrder } }),
    database,
  );
  try {
    await active.context.orders.insertMany({ data: orderRows });
    assert.equal(await active.context.bigOrders.count(), 1);
    const views = await database.db.listCollections({ type: "view" }).toArray();
    assert.deepEqual(
      views.map((view) => view.name),
      ["big_orders"],
    );
  } finally {
    await active.close();
  }
}

/** A materialized view keeps its rows until `refresh`. */
async function materializedView(database: TestMongo): Promise<void> {
  const DailyCount = defineView(
    "DailyCount",
    (t) => ({ id: t.id("objectId"), customerId: t.string(), orders: t.integer() }),
    {
      query: sql`select customer_id, count(*) as orders from orders group by customer_id`,
      kind: "materialized",
      reads: [Order],
    },
  );
  const active = await migrated(
    defineDatabase({ entities: { orders: Order, counts: DailyCount } }),
    database,
  );
  try {
    await active.context.orders.insertMany({ data: orderRows });
    await active.context.counts.refresh();
    assert.equal(await active.context.counts.count(), 2);
  } finally {
    await active.close();
  }
}

/** A throwing hook undoes its write; an audited write records the actor and field names only. */
async function hooksAndAudit(database: TestMongo): Promise<void> {
  const active = await migrated(defineDatabase({ entities: { accounts: Account } }), database);
  try {
    await assert.rejects(
      active.context.accounts.insert({ data: { email: "x@blocked.test", plan: "free" } }),
      /RELKIT_DB_HOOK_FAILED/u,
    );
    assert.equal(await active.context.accounts.count(), 0);
    await runDatabaseInvocation(
      new Map([["main", active]]) as never,
      { routing: { access: "write", actor: async () => "user_7" } },
      async (invocation) => {
        const db = invocation.database("main") as { accounts: Rows };
        const row = await db.accounts.insert({ data: { email: "a@acme.test", plan: "free" } });
        await db.accounts.update({ where: { id: row.id }, data: { plan: "pro" } });
      },
    );
    const records = await database.db
      .collection("relkit_audit_records")
      .find({}, { projection: { _id: 0 } })
      .sort({ at: 1, action: 1 })
      .toArray();
    assert.deepEqual(
      records.map((record) => [record.actor, record.entity, record.action]),
      [
        ["user_7", "Account", "insert"],
        ["user_7", "Account", "update"],
      ],
    );
    assert.deepEqual(records[1]!.fields, ["plan"]);
    // Each record names its row by the primary key: the ObjectId as its 24-character text.
    const account = await active.context.accounts.findOneOrFail({
      where: { email: "a@acme.test" },
    });
    assert.match(String(account.id), /^[0-9a-f]{24}$/u);
    for (const record of records) assert.deepEqual(record.key, { id: account.id });
    assert.ok(!JSON.stringify(records).includes("acme.test"), "no value is recorded");
  } finally {
    await active.close();
  }
}
