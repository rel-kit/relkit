/**
 * The migrations of a database service on a SQLite file: `create` writes a migration from the
 * entity diff that imports `Migration` from RelKit and a snapshot, a second `create` without
 * changes writes nothing, `up` applies each migration once, `status` lists applied, pending and
 * unknown ones, `drift` compares the entities with the snapshot, `down` reverts the last one, and
 * `create --initial` adopts an existing schema or refuses one it cannot adopt, by name.
 */
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { NodeSqliteDialect } from "@mikro-orm/sql";
import { afterEach, beforeEach, expect, test } from "vitest";
import { defineDatabase, defineEntity, type DatabaseService } from "../../src/database/index.js";
import { openMigrations } from "../../src/database/migration-runner.js";
import { activateDatabaseService } from "../../src/database/activate-database.js";
import { database } from "./fixtures.js";

let root: string;
beforeEach(async () => {
  // Inside the repository, so a migration file's `relkit` import resolves.
  const cache = join(import.meta.dirname, "../../.relkit");
  await mkdir(cache, { recursive: true });
  root = await mkdtemp(join(cache, "relkit-migrations-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const open = (service: DatabaseService<any, any> = database, path = join(root, "app.sqlite")) =>
  openMigrations(service, {
    connection: { entry: "default", adapterId: "sqlite", path },
    sqliteDialect: (file) => new NodeSqliteDialect(file),
    folder: join(root, "migrations"),
  });

test("create, up, status and down on SQLite", async () => {
  const first = await open();
  try {
    const created = await first.create({ name: "initial" });
    expect(created.file).toMatch(/^Migration\d{14}_initial\.ts$/);
    expect(created.statements).toBeGreaterThan(0);
    const files = await readdir(join(root, "migrations"));
    expect(files.sort()).toEqual([".snapshot.json", created.file]);
    const source = await readFile(join(root, "migrations", created.file!), "utf8");
    expect(source).toContain('import { Migration } from "relkit/database/migrations";');
    expect(await first.create()).toEqual({ statements: 0 });
    const name = created.file!.replace(/\.ts$/, "");
    expect(await first.status()).toEqual({ executed: [], pending: [name], unknown: [] });
    const told: string[] = [];
    const onMigration = (migration: string, stage: string) => told.push(`${stage} ${migration}`);
    expect(await first.up({ onMigration })).toEqual([name]);
    expect(await first.up({ onMigration })).toEqual([]);
    expect(told).toEqual([`started ${name}`, `finished ${name}`]);
    expect(await first.status()).toEqual({ executed: [name], pending: [], unknown: [] });
    expect(await first.drift()).toBe(false);
    await first.down({ onMigration });
    expect(told.slice(2)).toEqual([`started ${name}`, `finished ${name}`]);
    expect((await first.status()).pending).toEqual([name]);
    await first.up();
  } finally {
    await first.close();
  }
});

test("drift and unknown migrations", async () => {
  const first = await open();
  const created = await first.create({ name: "initial" });
  await first.up();
  await first.close();
  const Changed = defineEntity("User", (t) => ({
    id: t.id(),
    email: t.string(),
    age: t.integer(),
  }));
  const changed = await open(defineDatabase({ entities: { users: Changed } }));
  try {
    expect(await changed.drift()).toBe(true);
  } finally {
    await changed.close();
  }
  // A migration the database ran that this folder does not hold, as after a rolled-back deploy.
  await rm(join(root, "migrations", created.file!));
  await writeFile(join(root, "migrations", "keep.txt"), "");
  const behind = await open();
  try {
    expect(await behind.status()).toEqual({
      executed: [created.file!.replace(/\.ts$/, "")],
      pending: [],
      unknown: [created.file!.replace(/\.ts$/, "")],
    });
  } finally {
    await behind.close();
  }
});

test("create --initial records an existing schema as applied", async () => {
  const path = join(root, "existing.sqlite");
  // Tables made outside migrations, as an older tool would have.
  const plain = await activateDatabaseService(database, {
    connection: { entry: "default", adapterId: "sqlite", path },
    sqliteDialect: (file) => new NodeSqliteDialect(file),
  });
  await plain.createSchema();
  await plain.close();
  const migrations = await open(database, path);
  try {
    const created = await migrations.create({ name: "initial", initial: true });
    expect(created).toMatchObject({ recorded: true });
    expect(created.file).toMatch(/_initial\.ts$/);
    expect(await migrations.up()).toEqual([]);
    expect((await migrations.status()).pending).toEqual([]);
  } finally {
    await migrations.close();
  }
});

test("create --initial refuses a database with some tables or applied migrations, by name", async () => {
  const path = join(root, "partial.sqlite");
  const plain = await activateDatabaseService(database, {
    connection: { entry: "default", adapterId: "sqlite", path },
    sqliteDialect: (file) => new NodeSqliteDialect(file),
  });
  await plain.createSchema();
  await plain.close();
  const first = await open(database, path);
  try {
    await first.create({ name: "initial", initial: true });
    const again = await first.create({ initial: true }).catch((error: Error) => error);
    expect(again).toMatchObject({ name: "MigrationAdoptionRefused" });
    expect((again as Error).message).toContain("already records applied migrations");
  } finally {
    await first.close();
  }
  // Another database with only the users table: the same folder's first migration is not recorded.
  const other = join(root, "some.sqlite");
  const sqlite = new DatabaseSync(other);
  sqlite.exec("create table users (id integer primary key, email text not null)");
  sqlite.close();
  const second = await open(database, other);
  try {
    const partial = await second.create({ initial: true }).catch((error: Error) => error);
    expect(partial).toMatchObject({ name: "MigrationAdoptionRefused" });
    expect((partial as Error).message).toContain("Only some tables of the entities exist (users)");
    expect((await second.status()).executed).toEqual([]);
  } finally {
    await second.close();
  }
});

test("a first migration on a database without entity tables leaves the Drizzle log and RelKit's tables alone", async () => {
  const path = join(root, "drizzle.sqlite");
  const sqlite = new DatabaseSync(path);
  sqlite.exec("create table __drizzle_migrations (id integer primary key, hash text not null)");
  sqlite.exec("create table relkit_job_runs (run_id text primary key)");
  sqlite.close();
  const migrations = await open(database, path);
  try {
    const created = await migrations.create({ name: "initial" });
    const source = await readFile(join(root, "migrations", created.file!), "utf8");
    expect(source).toMatch(/create table \\`users\\`/);
    expect(source).not.toContain("__drizzle_migrations");
    expect(source).not.toContain("relkit_job_runs");
  } finally {
    await migrations.close();
  }
});

test("a first migration on tables made before RelKit's migrations is refused until --initial adopts them", async () => {
  const path = join(root, "adopt.sqlite");
  const plain = await activateDatabaseService(database, {
    connection: { entry: "default", adapterId: "sqlite", path },
    sqliteDialect: (file) => new NodeSqliteDialect(file),
  });
  await plain.createSchema();
  await plain.close();
  const migrations = await open(database, path);
  try {
    const refused = await migrations.create({ name: "auth" }).catch((error: Error) => error);
    expect(refused).toMatchObject({ name: "MigrationAdoptionRefused" });
    expect((refused as Error).message).toContain("(users, memberships)");
    expect((refused as Error).message).toContain("relkit db migrate create --initial");
    expect(await readdir(join(root, "migrations")).catch(() => [])).toEqual([]);
    expect(await migrations.create({ initial: true })).toMatchObject({ recorded: true });
    expect(await migrations.create({ name: "auth" })).toEqual({ statements: 0 });
  } finally {
    await migrations.close();
  }
});

test("create --initial without a migration file refuses only some tables and names the missing", async () => {
  const path = join(root, "partial-first.sqlite");
  const sqlite = new DatabaseSync(path);
  sqlite.exec("create table users (id integer primary key, email text not null)");
  sqlite.close();
  const migrations = await open(database, path);
  try {
    const refused = await migrations.create({ initial: true }).catch((error: Error) => error);
    expect(refused).toMatchObject({ name: "MigrationAdoptionRefused" });
    expect((refused as Error).message).toContain("memberships do not exist");
    expect(await readdir(join(root, "migrations")).catch(() => [])).toEqual([]);
  } finally {
    await migrations.close();
  }
});
