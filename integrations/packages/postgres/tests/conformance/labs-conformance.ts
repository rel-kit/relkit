/**
 * Conformance of the Labs capabilities of `relkit/database` on Postgres for one runtime: run it with
 * `bun` and with `node --experimental-strip-types` on Node 22 and Node 24, against
 * `RELKIT_TEST_POSTGRES_URL` or a container (`RELKIT_TEST_DOCKER=1`). It imports the built packages.
 * Views: a generated migration creates a database view and a materialized view from their queries;
 * a virtual entity, the view and the materialized view return their rows, the materialized view
 * changes only after `refresh`, and no view has a write method. Hooks and audit: the migration
 * creates `relkit_audit_records`; a throwing hook fails the write with `RELKIT_DB_HOOK_FAILED` and keeps no
 * row or record; an audited update records the actor and the field names, never a value.
 * Filters: a tenant filter on reads, counts, pages, relation loads and writes, failing closed
 * without its params. Lock and connection codes: `labs-errors.ts`.
 */
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { defineDatabase, defineEntity, defineView, sql } from "relkit/database";
import { openMigrations } from "relkit/database/server";
import { activateDatabaseService, runDatabaseInvocation } from "relkit/database/server";
import { acquirePostgres } from "../postgres-harness.ts";
import { assertConnectionFailed, assertLockConflict } from "./labs-errors.ts";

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
    kind: "view",
    reads: [Order],
  },
);
const DailyCount = defineView(
  "DailyCount",
  (t) => ({ customerId: t.string().primary(), orders: t.integer() }),
  {
    query: sql`select customer_id, count(*) as orders from orders group by customer_id`,
    kind: "materialized",
    reads: [Order],
  },
);
const service = defineDatabase({
  entities: { orders: Order, totals: CustomerTotal, bigOrders: BigOrder, counts: DailyCount },
});
const postgresDriver = () => import("@relkit/postgres/database");
const Account = defineEntity(
  "Account",
  (t) => ({ id: t.id(), email: t.string().unique(), plan: t.string() }),
  {
    audit: true,
    hooks: {
      beforeInsert: ({ data }) => {
        if (String(data.email).endsWith("@blocked.test")) throw new Error("blocked");
      },
    },
  },
);
const accounts = defineDatabase({ entities: { accounts: Account } });
const Organization = defineEntity("Organization", (t) => ({
  id: t.id(),
  name: t.string(),
  projects: () => t.hasMany(Project, "organization"),
}));
const Project = defineEntity(
  "Project",
  (t) => ({
    id: t.id(),
    tenantId: t.string(),
    name: t.string(),
    archived: t.boolean().default(false),
    organization: () => t.belongsTo(Organization),
  }),
  {
    filters: {
      tenant: {
        where: (params: { tenantId: string }) => ({ tenantId: params.tenantId }),
        enabled: true,
      },
      live: { where: { archived: false }, enabled: true },
    },
  },
);
const projects = defineDatabase({ entities: { organizations: Organization, projects: Project } });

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
  const filtered = await activateDatabaseService(projects, { connection, postgresDriver });
  try {
    await filtered.createSchema();
    const all = filtered.context.withFilters({ tenant: false, live: false });
    const org = await all.organizations.insert({ data: { name: "Acme" } });
    await all.projects.insertMany({
      data: [
        { tenantId: "a", name: "a-live", organization: org.id },
        { tenantId: "a", name: "a-archived", archived: true, organization: org.id },
        { tenantId: "b", name: "b-live", organization: org.id },
      ],
    });
    const tenant = filtered.context.withFilters({ tenant: { tenantId: "a" } });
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
    const renamed = await tenant.projects.update({ where: { id: other.id }, data: { name: "x" } });
    assert.equal(renamed, null);
    assert.equal(await tenant.projects.deleteMany({ where: {} }), 1);
    await assert.rejects(filtered.context.projects.findMany(), { code: "RELKIT_DB_FILTER_PARAMS" });
    console.log(`filters: pass on ${runtime}`);
  } finally {
    await filtered.close();
  }
  const auditFolder = await mkdtemp(join(base, "audit-"));
  try {
    const auditMigrations = await openMigrations(accounts, {
      connection,
      postgresDriver,
      folder: auditFolder,
    });
    const auditMigration = await auditMigrations.create({ name: "audit" });
    assert.match(
      await readFile(join(auditFolder, auditMigration.file!), "utf8"),
      /create table "relkit_audit_records"/u,
    );
    await auditMigrations.up();
    await auditMigrations.close();
  } finally {
    await rm(auditFolder, { recursive: true, force: true });
  }
  const audited = await activateDatabaseService(accounts, { connection, postgresDriver });
  try {
    await assert.rejects(
      audited.context.accounts.insert({ data: { email: "x@blocked.test", plan: "free" } }),
      { code: "RELKIT_DB_HOOK_FAILED" },
    );
    assert.equal(await audited.context.accounts.count(), 0);
    await runDatabaseInvocation(
      new Map([["main", audited]]) as never,
      { routing: { access: "write", actor: async () => "user_7" } },
      async (invocation) => {
        const db = invocation.database("main") as typeof audited.context;
        const row = await db.accounts.insert({ data: { email: "a@acme.test", plan: "free" } });
        await db.accounts.update({ where: { id: row.id }, data: { plan: "pro" } });
      },
    );
    const records = await database.query(
      "select actor, entity, action, key::text as key, fields::text as fields from relkit_audit_records order by at",
    );
    // Each record names its row by the primary key, and by nothing else.
    const account = await audited.context.accounts.findOneOrFail({
      where: { email: "a@acme.test" },
    });
    for (const record of records)
      assert.deepEqual(JSON.parse(String(record.key)), { id: account.id });
    assert.deepEqual(
      records.map((record) => [record.actor, record.entity, record.action]),
      [
        ["user_7", "Account", "insert"],
        ["user_7", "Account", "update"],
      ],
    );
    assert.deepEqual(JSON.parse(String(records[1]!.fields)), ["plan"]);
    assert.ok(!JSON.stringify(records).includes("acme.test"), "no value is recorded");
    console.log(`hooks and audit: pass on ${runtime}`);
  } finally {
    await audited.close();
  }
  await assertLockConflict({ connection, postgresDriver });
  await assertConnectionFailed({ connection, postgresDriver });
  console.log(`lock and connection codes: pass on ${runtime}`);
} finally {
  await rm(folder, { recursive: true, force: true });
  await database.close();
}
