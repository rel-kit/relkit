/**
 * Entity filters (Labs) on in-memory SQLite: an enabled filter and a tenant filter with params apply
 * to `findOne`, `findMany`, pages, `count`, relation loads and the key and bulk writes; a tenant
 * filter without params fails closed with `RELKIT_DB_FILTER_PARAMS`; a call can turn a filter off;
 * and a replaced `findOne` is not a filter.
 */
import { NodeSqliteDialect } from "@mikro-orm/sql";
import { afterEach, beforeEach, expect, test } from "vitest";
import { defineDatabase, defineEntity } from "../../src/database/index.js";
import { activateDatabaseService } from "../../src/database/activate-database.js";
import { openMemory } from "./fixtures.js";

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

let active: Awaited<ReturnType<typeof activateDatabaseService<typeof database>>>;
beforeEach(async () => {
  active = await activateDatabaseService(database, {
    connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect: (path) => new NodeSqliteDialect(path),
  });
  await active.createSchema();
  const all = active.context.withFilters({ tenant: false, live: false });
  const org = await all.organizations.insert({ data: { name: "Acme" } });
  for (const [tenantId, name, archived] of [
    ["a", "a-live", false],
    ["a", "a-archived", true],
    ["b", "b-live", false],
  ] as const)
    await all.projects.insert({ data: { tenantId, name, archived, organization: org.id } });
});
afterEach(() => active.close());

test("a tenant filter with params applies to every read and relation load", async () => {
  const db = active.context.withFilters({ tenant: { tenantId: "a" } });
  expect((await db.projects.findMany()).map((row) => row.name)).toEqual(["a-live"]);
  expect(await db.projects.count()).toBe(1);
  expect(await db.projects.findOne({ where: { name: "b-live" } })).toBeNull();
  expect((await db.projects.findMany({ page: 1 })).total).toBe(1);
  const org = await db.organizations.findOneOrFail({
    where: { name: "Acme" },
    populate: ["projects"],
  });
  expect(org.projects.map((row) => row.name)).toEqual(["a-live"]);
  // A call can turn the enabled filter off and keep the tenant.
  expect(await db.projects.count({ filters: { live: false } })).toBe(2);
  // A transaction keeps the context's params.
  expect(await db.transaction((tx) => tx.projects.count())).toBe(1);
});

test("an active tenant filter without params fails closed", async () => {
  await expect(active.context.projects.findMany()).rejects.toMatchObject({
    code: "RELKIT_DB_FILTER_PARAMS",
  });
  await expect(
    active.context.organizations.findOne({ where: { name: "Acme" }, populate: ["projects"] }),
  ).rejects.toMatchObject({ code: "RELKIT_DB_FILTER_PARAMS" });
  await expect(
    active.context.projects.updateMany({ where: {}, data: { name: "x" } }),
  ).rejects.toMatchObject({ code: "RELKIT_DB_FILTER_PARAMS" });
  expect(await active.context.projects.count({ filters: { tenant: false } })).toBe(2);
});

test("filters limit key and bulk writes to the rows they keep", async () => {
  const all = active.context.withFilters({ tenant: false, live: false });
  const other = await all.projects.findOneOrFail({ where: { name: "b-live" } });
  const db = active.context.withFilters({ tenant: { tenantId: "a" } });
  expect(await db.projects.update({ where: { id: other.id }, data: { name: "taken" } })).toBeNull();
  expect(await db.projects.delete({ where: { id: other.id } })).toBeNull();
  expect(await db.projects.updateMany({ where: {}, data: { name: "renamed" } })).toBe(1);
  expect(await db.projects.deleteMany({ where: {} })).toBe(1);
  expect((await all.projects.findMany({ orderBy: { id: "asc" } })).map((row) => row.name)).toEqual([
    "a-archived",
    "b-live",
  ]);
});

test("defineEntity rejects a filter without a where", () => {
  expect(() =>
    // @ts-expect-error -- a filter needs a where.
    defineEntity("Bad", (t) => ({ id: t.id() }), { filters: { broken: { enabled: true } } }),
  ).toThrow('Entity Bad filter "broken" needs a where');
});

test("defineEntity rejects an unknown option of a filter, such as the removed default", () => {
  expect(() =>
    defineEntity("Bad", (t) => ({ id: t.id(), archived: t.boolean() }), {
      // The old spelling: ignoring it would leave the filter off.
      filters: { live: { where: { archived: false }, default: true } as never },
    }),
  ).toThrow('Entity Bad filter "live" has an unknown option "default"; use where and enabled');
});

test("a replaced findOne is not a filter: findMany still returns the hidden rows", async () => {
  const fixture = await openMemory();
  try {
    await fixture.context.users.insert({ data: { email: "off@acme.com", active: false } });
    expect(await fixture.context.users.findOne({ where: { email: "off@acme.com" } })).toBeNull();
    expect(await fixture.context.users.findMany()).toHaveLength(1);
  } finally {
    await fixture.close();
  }
});
