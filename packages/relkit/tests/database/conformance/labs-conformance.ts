/**
 * Conformance of the Labs capabilities of `relkit/database` for one Tier 1 runtime, on that
 * runtime's own SQLite driver: run it with `bun` on Bun and with `node --experimental-strip-types`
 * on Node 22 and Node 24. It imports the built package. Each capability is a section: filters
 * (tenant first) on reads, pages, counts, relation loads and writes.
 */
import { strict as assert } from "node:assert";
import { defineDatabase, defineEntity } from "relkit/database";
import { activateDatabaseService } from "relkit/database/server";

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
  await assert.rejects(active.context.projects.findMany(), /RELKIT_DB_FILTER_PARAMS/);
  console.log(`filters: pass on ${runtime}`);
} finally {
  await active.close();
}
