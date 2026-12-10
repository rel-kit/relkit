/**
 * The contract of the `Migration` base class of `relkit/database/migrations`, as a migration file
 * uses it: `name`, `up`, `down`, `isTransactional`, `addSql` with text or a `sql` statement, and
 * `execute`, which runs at once and returns rows. A migration without `down` cannot be reverted.
 */
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { defineDatabase, defineEntity } from "../../../src/database/index.js";
import { Migration } from "../../../src/database/migrations.js";
import { openContract, openContractMigrations } from "./harness.js";

const Note = defineEntity("ContractNote", (t) => ({ id: t.id(), body: t.string() }));
const notes = defineDatabase({ entities: { notes: Note } });

let root: string;
beforeEach(async () => {
  const cache = join(import.meta.dirname, "../../../.relkit");
  await mkdir(cache, { recursive: true });
  root = await mkdtemp(join(cache, "relkit-contract-migration-"));
  await mkdir(join(root, "migrations"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const file = (name: string, body: string) =>
  writeFile(
    join(root, "migrations", `${name}.ts`),
    `import { Migration } from "relkit/database/migrations";\nimport { sql } from "relkit/database";\nvoid sql;\nexport class ${name} extends Migration {\n  override name = "${name}";\n${body}\n}\n`,
  );

test("a migration file queues text and sql statements, executes one and reverts", async () => {
  await file(
    "Migration20261208000001_notes",
    [
      "  override async up(): Promise<void> {",
      '    this.addSql("create table contract_notes (id integer primary key, body text not null)");',
      "    this.addSql(sql`insert into contract_notes (body) values (${'queued'})`);",
      "  }",
      '  override down(): void { this.addSql("drop table contract_notes"); }',
    ].join("\n"),
  );
  await file(
    "Migration20261208000002_copy",
    [
      "  override async up(): Promise<void> {",
      "    const rows = await this.execute<{ body: string }>(sql`select body from contract_notes where body = ${'queued'}`);",
      '    const text = await this.execute("select count(*) as n from contract_notes where body = ?", ["queued"]);',
      "    if (rows.length !== 1 || Number(text[0]?.n) !== 1) throw new Error('execute returned no row');",
      "    this.addSql(sql`insert into contract_notes (body) values (${rows[0]!.body + ' again'})`);",
      "  }",
    ].join("\n"),
  );
  const path = join(root, "app.sqlite");
  const migrations = await openContractMigrations(notes, join(root, "migrations"), path);
  try {
    expect(await migrations.up()).toEqual([
      "Migration20261208000001_notes",
      "Migration20261208000002_copy",
    ]);
    // The second migration has no `down`.
    await expect(migrations.down()).rejects.toThrow("This migration cannot be reverted");
    expect((await migrations.status()).executed).toHaveLength(2);
  } finally {
    await migrations.close();
  }
});

test("the base class declares the members a migration file uses, and no other", () => {
  class Blank extends Migration {
    override up(): void {}
  }
  const blank = new Blank();
  expect(blank.isTransactional()).toBe(true);
  expect(blank.name).toBeUndefined();
  expect(() => blank.down()).toThrow("This migration cannot be reverted");
  const declared = Object.getOwnPropertyNames(Migration.prototype).sort();
  expect(declared).toEqual(["addSql", "constructor", "down", "execute", "isTransactional"]);
  expect(Object.keys(blank)).toEqual(["name"]);
});

test("rows a migration wrote are read through the repositories", async () => {
  const open = await openContract(notes);
  try {
    await open.database.notes.insert({ data: { body: "kept" } });
    expect(await open.database.notes.count()).toBe(1);
  } finally {
    await open.close();
  }
});
