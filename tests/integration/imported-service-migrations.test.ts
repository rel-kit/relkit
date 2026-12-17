/**
 * The migrations of an imported service's entities (design D15; task 5.5), on SQLite and, with
 * `RELKIT_TEST_POSTGRES_URL`, on Postgres: after the
 * application imports the package, `relkit check` reports the import's tables as pending, naming
 * the import and its version, and `relkit db migrate create` writes a migration of those two
 * prefixed tables only; after the package adds a column, the check names the new version and the
 * column, and the next migration adds it.
 */
import { expect, test } from "bun:test";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { build } from "../compiler/library-build-fixture.ts";
import { DIALECTS, migrate as run } from "./imported-service-dialects.ts";
import { builtPackage, cli, importingApp } from "./imported-service-fixture.ts";

registerCommandCleanup();

/** The newest migration file of the application's database service. */
async function newestMigration(root: string): Promise<string> {
  const folder = join(root, "src/services/database/migrations");
  const files = (await readdir(folder)).filter((file) => file.endsWith(".ts")).sort();
  return readFile(join(folder, files.at(-1)!), "utf8");
}

for (const dialect of DIALECTS)
  test(`${dialect.name}: an import's tables are migrated, and a package upgrade asks for a migration`, async () => {
    const packageRoot = await builtPackage("entities-package");
    const root = await importingApp(packageRoot, "import-entities-app");
    const env = await dialect.prepare(root);
    const migrate = (_root: string, ...args: string[]) => run(root, env, ...args);
    // A quoted name as the migration file writes it: SQLite's backticks are escaped in the file.
    const q = (name: string) => (dialect.name === "sqlite" ? `\\\`${name}\\\`` : `"${name}"`);
    // The application's own first migration, from before it imported the package.
    const imported = join(root, "src/services/payments/service.ts");
    const source = await readFile(imported, "utf8");
    await rm(join(root, "src/services/payments"), { recursive: true });
    // Each migration is named: two made in one second would otherwise share a file name.
    const own = await migrate(root, "create", "--name", "own");
    expect(own.code, own.output).toBe(0);
    expect((await migrate(root, "up")).code).toBe(0);
    await mkdir(join(root, "src/services/payments"));
    await writeFile(imported, source);

    const pending = await cli(root, "check");
    expect(pending.code).not.toBe(0);
    expect(pending.output).toContain("RELKIT_DB_MIGRATION_PENDING");
    expect(pending.output).toContain(
      "The import payments (@acme/moyasar 1.2.0) needs the table payments_payments",
    );
    const created = await migrate(root, "create", "--name", "imported");
    expect(created.code, created.output).toBe(0);
    const first = await newestMigration(root);
    expect(first).toContain(`create table ${q("payments_payments")}`);
    expect(first).toContain(`create table ${q("payments_refunds")}`);
    expect(first.match(/create table/gu)).toHaveLength(2);
    expect((await migrate(root, "up")).code).toBe(0);
    const current = await cli(root, "check");
    expect(current.code, current.output).toBe(0);

    // The package's next version adds a column.
    const entity = join(packageRoot, "src/services/moyasar/entities/payment.entity.ts");
    await writeFile(
      entity,
      (await readFile(entity, "utf8")).replace(
        "email: t.string(),",
        'email: t.string(),\n  status: t.string().default("paid"),',
      ),
    );
    const manifest = join(packageRoot, "package.json");
    await writeFile(manifest, (await readFile(manifest, "utf8")).replace('"1.2.0"', '"1.3.0"'));
    const rebuilt = await build(packageRoot);
    expect(rebuilt.code, rebuilt.output).toBe(0);
    const upgraded = await cli(root, "check");
    expect(upgraded.code).not.toBe(0);
    expect(upgraded.output).toContain(
      "The import payments (@acme/moyasar 1.3.0) needs the column payments_payments.status",
    );
    expect((await migrate(root, "create", "--name", "upgrade")).code).toBe(0);
    expect(await newestMigration(root)).toContain(
      // Postgres writes `add`, SQLite `add column`.
      `alter table ${q("payments_payments")} add ${dialect.name === "sqlite" ? "column " : ""}${q("status")}`,
    );
    expect((await migrate(root, "up")).code).toBe(0);
    const migrated = await cli(root, "check");
    expect(migrated.code, migrated.output).toBe(0);
  }, 300_000);
