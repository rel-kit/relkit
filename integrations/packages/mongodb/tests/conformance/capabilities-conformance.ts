/**
 * The database capabilities on MongoDB for one runtime, as the D4 table offers them: filters, a
 * relation load included, hooks with the audit trail, and the coded error of a unique key. MongoDB
 * runs no SQL, so it holds no view of any kind: those sections check that the service and its
 * migrations refuse each kind with `RELKIT_DB_VIEW_DIALECT` and create nothing. Run it with `bun`
 * and with `node --experimental-strip-types` on Node 22 and Node 24, against the replica set of
 * `RELKIT_TEST_MONGO_URL`. It imports the built packages. Each section runs on its own database and
 * reports pass or fail by itself, so one failing capability does not hide the others; the script
 * exits with 1 when a section fails.
 */
import { strict as assert } from "node:assert";
import { DatabaseError, defineDatabase, defineView, sql } from "relkit/database";
import { openMigrations } from "relkit/database/server";
import { activateDatabaseService, runDatabaseInvocation } from "relkit/database/server";
import { acquireMongo, type TestMongo } from "../mongo-harness.ts";
import { Account, Order, Organization, Project, Task } from "./capabilities-entities.ts";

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
await section("views: every kind is refused", refusedViews);
await section("views: a view alone is refused", keylessView);
await section("hooks and audit", hooksAndAudit);
await section("error codes", errorCodes);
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
    await assert.rejects(active.context.tasks.findMany(), { code: "RELKIT_DB_FILTER_PARAMS" });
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

/** Each kind beside an entity with an ObjectId key: a type error, and refused when opened. */
async function refusedViews(database: TestMongo): Promise<void> {
  for (const kind of ["virtual", "view", "materialized"] as const) {
    const Summary = defineView(
      "Summary",
      (t) => ({ id: t.id("objectId"), customerId: t.string(), total: t.float() }),
      {
        query: sql`select customer_id, sum(amount) as total from orders group by customer_id`,
        kind,
      },
    );
    // @ts-expect-error a service of a mongo() entry holds no view
    const service = defineDatabase({ entities: { orders: Order, summaries: Summary } });
    await assertRefused(service, database, "Summary");
  }
}

/** A view in a service the types cannot tell is MongoDB's is refused when it opens. */
async function keylessView(database: TestMongo): Promise<void> {
  const Totals = defineView("Totals", (t) => ({ customerId: t.string(), total: t.float() }), {
    query: "select customer_id, sum(amount) as total from orders group by customer_id",
  });
  await assertRefused(defineDatabase({ entities: { totals: Totals } }), database, "Totals");
}

/** The migrations and the service refuse the view, and nothing is created. */
async function assertRefused(service: Service, database: TestMongo, view: string): Promise<void> {
  await assert.rejects(migrated(service, database), { code: "RELKIT_DB_VIEW_DIALECT" });
  const connection = { entry: "default", adapterId: "mongo", url: database.url };
  await assert.rejects(
    activateDatabaseService(service, { connection, mongoDriver }),
    new RegExp(`View ${view} is declared in a service of database.default`),
  );
  assert.deepEqual(await database.db.listCollections().toArray(), [], "nothing was created");
}

/** A throwing hook undoes its write; an audited write records the actor and field names only. */
async function hooksAndAudit(database: TestMongo): Promise<void> {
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

/** A duplicate unique key reaches the caller as `RELKIT_DB_UNIQUE_VIOLATION`, cause a plain Error. */
async function errorCodes(database: TestMongo): Promise<void> {
  const active = await migrated(defineDatabase({ entities: { accounts: Account } }), database);
  try {
    await active.context.accounts.insert({ data: { email: "a@acme.test", plan: "free" } });
    const error = await active.context.accounts
      .insert({ data: { email: "a@acme.test", plan: "pro" } })
      .then(
        () => new Error("the insert did not fail"),
        (thrown: unknown) => thrown,
      );
    assert.ok(error instanceof DatabaseError, String(error));
    assert.equal(error.code, "RELKIT_DB_UNIQUE_VIOLATION");
    if (error.cause !== undefined)
      assert.equal(Object.getPrototypeOf(error.cause), Error.prototype);
  } finally {
    await active.close();
  }
}
