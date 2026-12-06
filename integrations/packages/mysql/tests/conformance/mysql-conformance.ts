/**
 * MySQL conformance of `relkit/database` for one runtime: CI runs it with `bun` on the Bun leg and
 * with `node --experimental-strip-types` on each Node leg, against the job's MySQL service
 * (`RELKIT_TEST_MYSQL_URL`). It imports the built packages, so the runtime loads the driver the
 * package ships with. It runs the repository methods, a commit and a rollback, the upsert key
 * rule, and the migrations: create, up, status, a second up that applies nothing, and a failed
 * migration whose earlier statement stays applied, because MySQL commits each schema statement.
 */
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { defineDatabase, defineEntity } from "relkit/database";
import { openMigrations } from "relkit/database/migrations";
import { activateDatabaseService } from "relkit/database/server";
import { acquireMysql } from "../mysql-harness.ts";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;
const Account = defineEntity("Account", (t) => ({
  id: t.id(),
  email: t.string().unique(),
  handle: t.string().unique().nullable(),
  plan: t.string().default("free"),
}));
const service = defineDatabase({ entities: { accounts: Account } });
const mysqlDriver = () => import("@relkit/mysql/database");

await repositories();
await migrations();
console.log(`MySQL conformance passed on ${runtime}`);

/** The repository methods, a commit, a rollback and the upsert key rule. */
async function repositories(): Promise<void> {
  const database = await acquireMysql();
  assert.ok(database, "Set RELKIT_TEST_MYSQL_URL");
  const active = await activateDatabaseService(service, {
    connection: { entry: "default", adapterId: "mysql", url: database.url },
    mysqlDriver,
  });
  try {
    await active.createSchema();
    const db = active.context;
    const ada = await db.accounts.insert({ data: { email: "ada@x" } });
    assert.equal(ada.plan, "free");
    await db.accounts.insertMany({ data: [{ email: "bob@x" }, { email: "cy@x" }] });
    assert.equal(await db.accounts.count({ where: {} }), 3);
    assert.equal(
      (await db.accounts.update({ where: { id: ada.id }, data: { plan: "pro" } }))?.plan,
      "pro",
    );
    await db.accounts.upsert({ where: { email: "cy@x" }, create: {}, update: { plan: "team" } });
    await db.accounts.delete({ where: { email: "bob@x" } });
    await db.transaction(async (tx) => {
      await tx.accounts.insert({ data: { email: "dee@x", handle: "dee" } });
      await tx.accounts.update({ where: { email: "ada@x" }, data: { plan: "team" } });
    });
    await assert.rejects(
      db.transaction(async (tx) => {
        await tx.accounts.insert({ data: { email: "eve@x" } });
        throw new Error("declined");
      }),
      /declined/,
    );
    const before = await database.query("select email, plan from accounts order by email");
    assert.deepEqual(before, [
      { email: "ada@x", plan: "team" },
      { email: "cy@x", plan: "team" },
      { email: "dee@x", plan: "free" },
    ]);
    await assert.rejects(
      db.accounts.upsert({ where: { email: "new@x" }, create: { handle: "dee" }, update: {} }),
      (error: { code?: string }) => error.code === "RELKIT_DB_UPSERT_KEY",
    );
    assert.deepEqual(
      await database.query("select email, plan from accounts order by email"),
      before,
    );
    console.log("repositories: methods, commit, rollback, upsert key");
  } finally {
    await active.close();
    await database.close();
  }
}

/** Create, up, status, a second up, and a failed migration that keeps its first statement. */
async function migrations(): Promise<void> {
  const database = await acquireMysql();
  assert.ok(database, "Set RELKIT_TEST_MYSQL_URL");
  // Inside the package, so a migration file resolves `relkit`.
  const base = join(import.meta.dirname, "../../.relkit");
  await mkdir(base, { recursive: true });
  const folder = await mkdtemp(join(base, "migrations-"));
  const open = () =>
    openMigrations(service, {
      connection: { entry: "default", adapterId: "mysql", url: database.url },
      mysqlDriver,
      folder,
    });
  try {
    const author = await open();
    const created = await author.create({ name: "accounts" });
    assert.ok(created.statements > 0 && created.file !== undefined);
    assert.equal((await author.up()).length, 1);
    assert.deepEqual((await author.status()).pending, []);
    assert.deepEqual(await author.up(), []);
    assert.equal(await author.drift(), false);
    await author.close();
    await writeFile(
      join(folder, "Migration20990101000000_broken.ts"),
      [
        'import { Migration } from "relkit/database/migrations";',
        "export class Migration20990101000000_broken extends Migration {",
        "  override async up(): Promise<void> {",
        '    this.addSql("create table `kept` (`id` int primary key);");',
        '    this.addSql("alter table `missing` add column `x` int;");',
        "  }",
        "}",
        "",
      ].join("\n"),
    );
    const failing = await open();
    try {
      await assert.rejects(failing.up());
    } finally {
      await failing.close();
    }
    // MySQL commits a schema statement at once: the first statement of the failed migration stays.
    const kept = await database.query("show tables like 'kept'");
    assert.equal(kept.length, 1);
    const log = await database.query("select name from mikro_orm_migrations");
    assert.equal(log.length, 1, "the failed migration is not recorded as applied");
    console.log("migrations: create, up, status, second up, failed migration keeps its DDL");
  } finally {
    await rm(folder, { recursive: true, force: true });
    await database.close();
  }
}
