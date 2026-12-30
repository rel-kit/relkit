/**
 * Conformance of the Labs capabilities of `relkit/database` for one Tier 1 runtime, on that
 * runtime's own SQLite driver: run it with `bun` on Bun and with `node --experimental-strip-types`
 * on Node 22 and Node 24. It imports the built package. Each capability is a section: filters
 * (tenant first) on reads, pages, counts, relation loads and writes; hooks and the audit trail (a
 * throwing hook undoes its write and its record, an audited write records the actor, the key and
 * the field names, never a value).
 */
import { strict as assert } from "node:assert";
import { defineDatabase, defineEntity, sql } from "relkit/database";
import { activateDatabaseService, runDatabaseInvocation } from "relkit/database/server";

const bun = typeof (process.versions as { bun?: string }).bun === "string";
const runtime = bun
  ? `bun ${(process.versions as { bun?: string }).bun}`
  : `node ${process.versions.node}`;
const { sqliteDialect } = (await import(
  bun ? "relkit/runtime/bun/sqlite" : "relkit/runtime/node/sqlite"
)) as { sqliteDialect: (path: string) => object };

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
const database = defineDatabase({ entities: { organizations: Organization, projects: Project } });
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
type Rows = Record<
  "insert" | "update" | "find" | "findOne" | "count",
  (...args: any[]) => Promise<any>
> & {
  [method: string]: (...args: any[]) => Promise<any>;
};

const active = await activateDatabaseService(database, {
  connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
  sqliteDialect,
});
try {
  await active.createSchema();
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
  console.log(`filters: pass on ${runtime}`);
} finally {
  await active.close();
}

const audited = await activateDatabaseService(accounts, {
  connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
  sqliteDialect,
});
try {
  await audited.createSchema();
  await assert.rejects(
    audited.context.accounts.insert({ data: { email: "x@blocked.test", plan: "free" } }),
    { code: "RELKIT_DB_HOOK_FAILED" },
  );
  assert.equal(await audited.context.accounts.count(), 0);
  await runDatabaseInvocation(
    new Map([["main", audited]]) as never,
    { routing: { access: "write", actor: async () => "user_7" } },
    async (invocation) => {
      const db = invocation.database("main") as { accounts: Rows };
      const row = await db.accounts.insert({ data: { email: "a@acme.test", plan: "free" } });
      await db.accounts.update({ where: { id: row.id }, data: { plan: "pro" } });
    },
  );
  const records = (await audited.context.query(
    sql`select actor, entity, action, key, fields from relkit_audit_records order by rowid`,
  )) as Array<Record<string, unknown>>;
  const account = await audited.context.accounts.findOneOrFail({
    where: { email: "a@acme.test" },
  });
  // Each record names its row by the primary key, and by nothing else.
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
