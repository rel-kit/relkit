/**
 * The migration contract: entities that did not change produce no new migration. The folder under
 * `fixtures/migrations` (SQLite), `fixtures/migrations-postgres` or `fixtures/migrations-mysql`
 * holds a migration and the recorded schema an earlier RelKit wrote for the contract entities on
 * that database. A release that moves the ORM beneath must still read them as up to date, so an
 * application's next `relkit db migrate create` writes nothing. `RELKIT_CONTRACT_DATABASE` picks the
 * database (`harness.ts`).
 */
import { cp, mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { defineDatabase, defineEntity } from "../../../src/database/index.js";
import { contractDatabase, Customer } from "./entities.js";
import { contractDialect, openContractMigrations } from "./harness.js";

const dialect = contractDialect();
const recorded = join(
  import.meta.dirname,
  dialect === "sqlite" ? "fixtures/migrations" : `fixtures/migrations-${dialect}`,
);
let root: string;
beforeEach(async () => {
  // Inside the repository, so a migration file's `relkit` import resolves.
  const cache = join(import.meta.dirname, "../../../.relkit");
  await mkdir(cache, { recursive: true });
  root = await mkdtemp(join(cache, "relkit-contract-migrations-"));
  await cp(recorded, join(root, "migrations"), { recursive: true });
});
afterEach(() => rm(root, { recursive: true, force: true }));

test("unchanged entities produce no new migration", async () => {
  const migrations = await openContractMigrations(
    contractDatabase,
    join(root, "migrations"),
    join(root, "app.sqlite"),
  );
  try {
    const before = (await readdir(join(root, "migrations"))).sort();
    expect(await migrations.drift()).toBe(false);
    expect(await migrations.create()).toEqual({ statements: 0 });
    expect((await readdir(join(root, "migrations"))).sort()).toEqual(before);
    // The recorded migration, written by an earlier release, still applies and reverts.
    const [name] = (await migrations.status()).pending;
    expect(await migrations.up()).toEqual([name]);
    expect(await migrations.drift()).toBe(false);
    expect(await migrations.create()).toEqual({ statements: 0 });
    expect(await migrations.down()).toEqual([name]);
  } finally {
    await migrations.close();
  }
});

test("a changed entity produces a migration", async () => {
  const Changed = defineEntity("ContractCustomer", (t) => ({
    id: t.id(),
    email: t.string().unique(),
    phone: t.string().nullable(),
  }));
  const migrations = await openContractMigrations(
    defineDatabase({ entities: { customers: Changed } }),
    join(root, "migrations"),
    join(root, "changed.sqlite"),
  );
  try {
    expect(await migrations.drift()).toBe(true);
    const created = await migrations.create({ name: "changed" });
    expect(created.file).toMatch(/_changed\.ts$/);
    expect(created.statements).toBeGreaterThan(0);
  } finally {
    await migrations.close();
  }
  expect(Customer.name).toBe("ContractCustomer");
});
