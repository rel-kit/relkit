/**
 * The database capabilities on MySQL for one runtime, as the D4 table offers them: filters, the
 * `virtual` and `view` kinds of a view, hooks with the audit trail, and the coded errors of a
 * failed write, a lock conflict and a refused connection. MySQL has no materialized views, so
 * that section checks the refusal (`RELKIT_DB_VIEW_DIALECT`). Run it with `bun` and with `node --experimental-strip-types` on
 * Node 22 and Node 24, against `RELKIT_TEST_MYSQL_URL`. It imports the built packages. Each section
 * runs on its own database and reports pass or fail by itself, so one failing capability does not
 * hide the others; the script exits with 1 when a section fails.
 */
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { defineDatabase, defineView, sql } from "relkit/database";
import { openMigrations } from "relkit/database/server";
import { activateDatabaseService, runDatabaseInvocation } from "relkit/database/server";
import { acquireMysql, type TestMysql } from "../mysql-harness.ts";
import { Account, Order, Organization, Project, orderRows } from "./capabilities-entities.ts";
import { assertErrorCodes, errorService } from "./capabilities-errors.ts";
import { assertConnectionFailed, assertLockConflict } from "./capabilities-locks.ts";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;
const mysqlDriver = () => import("@relkit/mysql/database");
const base = join(import.meta.dirname, "../../.relkit");
type Service = Parameters<typeof activateDatabaseService>[0];
type Rows = { [method: string]: (...args: any[]) => Promise<any> };

const failed: string[] = [];
await section("filters", filters);
await section("views: virtual", virtualView);
await section("views: view", databaseView);
await section("views: materialized is refused", materializedView);
await section("hooks and audit", hooksAndAudit);
await section("error codes", errorCodes);
if (failed.length > 0) {
  console.log(`MySQL capabilities failed on ${runtime}: ${failed.join(", ")}`);
  process.exit(1);
}
console.log(`MySQL capabilities passed on ${runtime}`);

/** Runs one capability on a fresh database and reports its result. */
async function section(name: string, run: (database: TestMysql) => Promise<void>): Promise<void> {
  const database = await acquireMysql();
  assert.ok(database, "Set RELKIT_TEST_MYSQL_URL");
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

/** Creates the service's schema with a generated migration, then opens it. */
async function migrated(service: Service, database: TestMysql) {
  const connection = { entry: "default", adapterId: "mysql", url: database.url };
  await mkdir(base, { recursive: true });
  const folder = await mkdtemp(join(base, "capabilities-"));
  try {
    const migrations = await openMigrations(service, { connection, mysqlDriver, folder });
    await migrations.create({ name: "capabilities" });
    await migrations.up();
    await migrations.close();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  return activateDatabaseService(service, { connection, mysqlDriver });
}

/** A tenant filter on reads, counts, pages, relation loads and writes; it fails closed. */
async function filters(database: TestMysql): Promise<void> {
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
    assert.deepEqual(
      (await tenant.projects.findMany()).map((row) => row.name),
      ["a-live"],
    );
    assert.equal(await tenant.projects.count(), 1);
    assert.equal((await tenant.projects.findMany({ page: 1 })).total, 1);
    const loaded = await tenant.organizations.findOneOrFail({
      where: { id: org.id },
      populate: ["projects"],
    });
    assert.deepEqual(
      loaded.projects.map((row) => row.name),
      ["a-live"],
    );
    const other = await all.projects.findOneOrFail({ where: { name: "b-live" } });
    assert.equal(
      await tenant.projects.update({ where: { id: other.id }, data: { name: "x" } }),
      null,
    );
    assert.equal(await tenant.projects.deleteMany({ where: {} }), 1);
    await assert.rejects(active.context.projects.findMany(), { code: "RELKIT_DB_FILTER_PARAMS" });
  } finally {
    await active.close();
  }
}

/** A virtual entity runs its query as a subquery and has no database object. */
async function virtualView(database: TestMysql): Promise<void> {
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
    database,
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
async function databaseView(database: TestMysql): Promise<void> {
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
    database,
  );
  try {
    await active.context.orders.insertMany({ data: orderRows });
    const big = await active.context.bigOrders.findOneOrFail({ where: { customerId: "a" } });
    assert.equal(big.amount, 160);
    assert.equal(await active.context.bigOrders.count(), 1);
    const [kind] = await database.query(
      "select table_type as kind from information_schema.tables where table_schema = database() and table_name = 'big_orders'",
    );
    assert.equal(String(kind?.kind ?? kind?.KIND), "VIEW");
  } finally {
    await active.close();
  }
}

/** MySQL has no materialized views: opening the service and its migrations refuse one. */
async function materializedView(database: TestMysql): Promise<void> {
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
  await assert.rejects(migrated(service, database), { code: "RELKIT_DB_VIEW_DIALECT" });
  const connection = { entry: "default", adapterId: "mysql", url: database.url };
  await assert.rejects(
    activateDatabaseService(service, { connection, mysqlDriver }),
    /View DailyCount is materialized, and database.default is mysql\(\)/u,
  );
  const tables = await database.query(
    "select table_name from information_schema.tables where table_schema = database()",
  );
  assert.deepEqual(tables, [], "no migration ran");
}

/** A throwing hook undoes its write; an audited write records the actor and field names only. */
async function hooksAndAudit(database: TestMysql): Promise<void> {
  const active = await migrated(defineDatabase({ entities: { accounts: Account } }), database);
  try {
    await assert.rejects(
      active.context.accounts.insert({ data: { email: "x@blocked.test", plan: "free" } }),
      { code: "RELKIT_DB_HOOK_FAILED" },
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
    const records = await database.query(
      "select actor, entity, action, `key`, fields from relkit_audit_records order by at, action",
    );
    // Each record names its row by the primary key, and by nothing else.
    const account = await active.context.accounts.findOneOrFail({
      where: { email: "a@acme.test" },
    });
    for (const { key } of records)
      assert.deepEqual(typeof key === "string" ? JSON.parse(key) : key, { id: account.id });
    assert.deepEqual(
      records.map((record) => [record.actor, record.entity, record.action]),
      [
        ["user_7", "Account", "insert"],
        ["user_7", "Account", "update"],
      ],
    );
    const names = records[1]!.fields;
    assert.deepEqual(typeof names === "string" ? JSON.parse(names) : names, ["plan"]);
    assert.ok(!JSON.stringify(records).includes("acme.test"), "no value is recorded");
  } finally {
    await active.close();
  }
}

/** A failed write, a lock conflict and a refused connection are coded (`capabilities-errors.ts`, `-locks.ts`). */
async function errorCodes(database: TestMysql): Promise<void> {
  const active = await migrated(errorService, database);
  try {
    await assertErrorCodes(active.context.withFilters({ tenant: false, live: false }));
  } finally {
    await active.close();
  }
  const entry = { connection: { entry: "default", adapterId: "mysql", url: database.url } };
  await assertLockConflict({ ...entry, mysqlDriver });
  await assertConnectionFailed({ ...entry, mysqlDriver });
}
