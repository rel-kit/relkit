/**
 * The `key` of an audit record (Labs) on SQLite: insert, update, upsert and delete record the
 * row's primary key, also when the write selects the row by another unique field; a composite key
 * is recorded whole; a record holds no other value; a record written by 0.13.1, before the column
 * existed, is read with an empty key after the upgrade's migration; an audit insert that fails
 * undoes its write; and migrations, which skip RelKit's own `relkit_*` tables, own this one.
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { NodeSqliteDialect } from "@mikro-orm/sql";
import { afterEach, beforeEach, expect, test } from "vitest";
import { defineDatabase, defineEntity, type DatabaseService } from "../../src/database/index.js";
import { activateDatabaseService } from "../../src/database/activate-database.js";
import { openMigrations, skippedTables } from "../../src/database/migration-runner.js";

const Account = defineEntity(
  "Account",
  (t) => ({ id: t.id(), email: t.string().unique(), plan: t.string() }),
  { audit: true },
);
const Seat = defineEntity(
  "Seat",
  (t) => ({
    organizationId: t.string().primary(),
    number: t.integer().primary(),
    holder: t.string(),
  }),
  { audit: true },
);
const database = defineDatabase({ entities: { accounts: Account, seats: Seat } });

const sqliteDialect = (path: string) => new NodeSqliteDialect(path);

/** Opens a service on in-memory SQLite with its tables. */
async function open<S extends DatabaseService<any, any>>(service: S, path = ":memory:") {
  const active = await activateDatabaseService(service, {
    connection: { entry: "default", adapterId: "sqlite", path },
    sqliteDialect,
  });
  if (path === ":memory:") await active.createSchema();
  return active;
}

/** Runs SQL on the service's connection. */
const execute = (active: { orm: { em: object } }, statement: string) =>
  (active.orm.em as { getConnection(): { execute(sql: string): Promise<unknown> } })
    .getConnection()
    .execute(statement) as Promise<Record<string, unknown>[]>;

/** Reads the audit trail with SQL: the action and the parsed key of each record, oldest first. */
async function audits(active: { orm: { em: object } }) {
  const rows = await execute(active, "select * from relkit_audit_records order by at, rowid");
  return rows.map((row) => ({
    ...(row as { entity: string; action: string; actor: string | null }),
    key: typeof row.key === "string" ? (JSON.parse(row.key) as unknown) : row.key,
  }));
}

test("insert, update, upsert and delete record the row's primary key", async () => {
  const active = await open(database);
  try {
    const { accounts } = active.context;
    const row = await accounts.insert({ data: { email: "a@acme.test", plan: "free" } });
    // Addressed by another unique field: the record still holds the primary key, not the email.
    await accounts.update({ where: { email: "a@acme.test" }, data: { plan: "pro" } });
    await accounts.upsert({
      where: { email: "a@acme.test" },
      create: { email: "a@acme.test", plan: "team" },
      update: { plan: "team" },
    });
    const added = await accounts.upsert({
      where: { email: "b@acme.test" },
      create: { email: "b@acme.test", plan: "free" },
      update: { plan: "free" },
    });
    await accounts.delete({ where: { email: "a@acme.test" } });
    const records = await audits(active);
    expect(records.map(({ action, key }) => [action, key])).toEqual([
      ["insert", { id: row.id }],
      ["update", { id: row.id }],
      ["upsert", { id: row.id }],
      ["upsert", { id: added.id }],
      ["delete", { id: row.id }],
    ]);
    expect(added.id).not.toBe(row.id);
    // No value of a row is stored: not the email a write was addressed by, nor a field it set.
    const text = JSON.stringify(records);
    for (const value of ["acme.test", "free", '"pro"', "team"]) expect(text).not.toContain(value);
  } finally {
    await active.close();
  }
});

test("a composite primary key is recorded whole", async () => {
  const active = await open(database);
  try {
    const { seats } = active.context;
    await seats.insert({ data: { organizationId: "org_1", number: 7, holder: "ada" } });
    await seats.insert({ data: { organizationId: "org_1", number: 8, holder: "bob" } });
    const records = await audits(active);
    expect(records.map(({ entity, action, key }) => [entity, action, key])).toEqual([
      ["Seat", "insert", { organizationId: "org_1", number: 7 }],
      ["Seat", "insert", { organizationId: "org_1", number: 8 }],
    ]);
    expect(JSON.stringify(records)).not.toContain("ada");
  } finally {
    await active.close();
  }
});

test("an audit insert that fails undoes its write", async () => {
  const active = await open(database);
  try {
    const { accounts } = active.context;
    const kept = await accounts.insert({ data: { email: "kept@acme.test", plan: "free" } });
    // The audit trail cannot be written from here on.
    await execute(active, "drop table relkit_audit_records");
    await expect(
      accounts.insert({ data: { email: "lost@acme.test", plan: "free" } }),
    ).rejects.toThrow();
    await expect(
      accounts.update({ where: { id: kept.id }, data: { plan: "pro" } }),
    ).rejects.toThrow();
    await expect(accounts.delete({ where: { id: kept.id } })).rejects.toThrow();
    expect(await accounts.findMany()).toEqual([
      { id: kept.id, email: "kept@acme.test", plan: "free" },
    ]);
  } finally {
    await active.close();
  }
});

test("migrations skip RelKit's own tables and still own the audit trail's table", () => {
  const skipped = (table: string, prefix?: string) =>
    skippedTables(prefix).some((rule) =>
      typeof rule === "string" ? rule === table : rule.test(table),
    );
  expect(skipped("relkit_job_runs")).toBe(true);
  expect(skipped("relkit_audit_records")).toBe(false);
  expect(skipped("relkit_audit_records_old")).toBe(true);
  expect(skipped("orders")).toBe(false);
  // Another prefix for RelKit's tables leaves the audit trail's name as it is.
  expect(skipped("app_job_runs", "app")).toBe(true);
  expect(skipped("relkit_audit_records", "app")).toBe(false);
});

let root: string;
beforeEach(async () => {
  // Inside the repository, so a migration file's `relkit` import resolves.
  const cache = join(import.meta.dirname, "../../.relkit");
  await mkdir(cache, { recursive: true });
  root = await mkdtemp(join(cache, "relkit-audit-key-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

test("a record written by 0.13.1 is read with an empty key after the upgrade's migration", async () => {
  const path = join(root, "app.sqlite");
  const options = {
    connection: { entry: "default", adapterId: "sqlite", path },
    sqliteDialect,
    folder: join(root, "migrations"),
  };
  // The audit trail's entity as 0.13.1 declared it: the table `audit_records`, without `key`.
  const AuditRecord = defineEntity(
    "AuditRecord",
    (t) => ({
      id: t.id("uuid"),
      entity: t.string(),
      action: t.string(),
      fields: t.json(),
      actor: t.string().nullable(),
      functionId: t.string().nullable(),
      invocationId: t.string().nullable(),
      at: t.datetime().default(() => new Date()),
    }),
    { table: "audit_records" },
  );
  const Plain = defineEntity("Account", (t) => ({
    id: t.id(),
    email: t.string().unique(),
    plan: t.string(),
  }));
  const before = defineDatabase({ entities: { accounts: Plain, audits: AuditRecord } });
  const first = await openMigrations(before, options);
  await first.create({ name: "initial" });
  await first.up();
  await first.close();
  const old = await open(before, path);
  await old.context.audits.insert({
    data: { entity: "Account", action: "update", fields: ["plan"], actor: "user_1" },
  });
  await old.close();

  // The upgrade: the generated migration creates the new table and drops the old one with its rows.
  const after = defineDatabase({ entities: { accounts: Account } });
  const second = await openMigrations(after, options);
  const created = await second.create({ name: "audit_key" });
  const file = join(root, "migrations", created.file!);
  const source = await readFile(file, "utf8");
  // A migration file writes each backtick of its SQL with a backslash.
  const statements = source.replaceAll("\\`", "`");
  expect(statements).toContain("create table `relkit_audit_records`");
  expect(statements).toContain("`key` json null");
  expect(statements).toContain("drop table if exists `audit_records`");
  // To keep the rows, the changelog says to rename the table and add the column instead.
  const up = source.slice(source.indexOf("override up()"), source.indexOf("override down()"));
  const kept = up.replace(
    /this\.addSql\([\s\S]*\);\n/u,
    [
      "this.addSql(`alter table \\`audit_records\\` rename to \\`relkit_audit_records\\`;`);",
      "    this.addSql(`alter table \\`relkit_audit_records\\` add column \\`key\\` json null;`);\n",
    ].join("\n"),
  );
  await writeFile(file, source.replace(up, kept));
  await second.up();
  await second.close();

  const active = await open(after, path);
  try {
    const row = await active.context.accounts.insert({
      data: { email: "a@acme.test", plan: "free" },
    });
    const records = await audits(active);
    expect(records.map(({ action, actor, key }) => [action, actor, key])).toEqual([
      ["update", "user_1", null],
      ["insert", null, { id: row.id }],
    ]);
  } finally {
    await active.close();
  }
});
