/**
 * Adopting tables for an imported service (design D15; task 5.7), on SQLite and, with
 * `RELKIT_TEST_POSTGRES_URL`, on Postgres. The application kept the package's tables as its own
 * entities before it imported the package: `relkit db migrate create` creates the prefixed tables
 * beside them, leaves them in place and says so, while `--adopt-tables` renames them, keeping their
 * rows, and renames them again after the import's folder is renamed.
 */
import { expect, test } from "bun:test";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { count, DIALECTS, type Dialect, migrate as run } from "./imported-service-dialects.ts";
import { builtPackage, cli, importingApp } from "./imported-service-fixture.ts";

registerCommandCleanup();

/** The variables of each application, from its dialect's `prepare`. */
const variables = new Map<string, Readonly<Record<string, string>>>();

/** Runs `relkit db migrate` in an application prepared by `keptTables`. */
function migrate(_dialect: Dialect, root: string, ...args: string[]) {
  return run(root, variables.get(root)!, ...args);
}

/** The package's entities as the application kept them before it imported the package. */
const OWN_ENTITIES = {
  "src/services/database/entities/payment.entity.ts": `import { defineEntity } from "relkit/database";

export const Payment = defineEntity("Payment", (t) => ({
  id: t.id(),
  orderId: t.string().index(),
  amount: t.integer(),
  email: t.string(),
}));
`,
  "src/services/database/entities/refund.entity.ts": `import { defineEntity } from "relkit/database";
import { Payment } from "./payment.entity.js";

export const Refund = defineEntity("Refund", (t) => ({
  id: t.id(),
  payment: () => t.belongsTo(Payment),
  amount: t.integer(),
}));
`,
};

/** The database service with the given entities. */
function databaseService(entities: string): string {
  return `import { defineDatabase } from "relkit/database";
import { Customer } from "./entities/customer.entity.js";
${entities.includes("Payment") ? 'import { Payment } from "./entities/payment.entity.js";\nimport { Refund } from "./entities/refund.entity.js";\n' : ""}
export const database = defineDatabase({ entities: { ${entities} } });
`;
}

/**
 * An application that kept the package's tables, with one payment and one refund in them, and
 * now imports the package as payments.
 */
async function keptTables(dialect: Dialect): Promise<string> {
  const root = await importingApp(await builtPackage("entities-package"), "import-entities-app");
  variables.set(root, await dialect.prepare(root));
  const imported = join(root, "src/services/payments/service.ts");
  const source = await readFile(imported, "utf8");
  await rm(join(root, "src/services/payments"), { recursive: true });
  for (const [path, text] of Object.entries(OWN_ENTITIES)) await writeFile(join(root, path), text);
  const service = join(root, "src/services/database/service.ts");
  await writeFile(
    service,
    databaseService("customers: Customer, payments: Payment, refunds: Refund"),
  );
  // Each migration is named: two made in one second would otherwise share a file name.
  for (const action of [["create", "--name", "own"], ["up"]]) {
    const ran = await migrate(dialect, root, ...action);
    expect(ran.code, ran.output).toBe(0);
  }
  await dialect.query(
    root,
    "insert into payments (order_id, amount, email) values ('o-1', 5, 'buyer@shop.example.com')",
  );
  await dialect.query(root, "insert into refunds (payment_id, amount) values (1, 2)");
  // The application now imports the package instead.
  await writeFile(service, databaseService("customers: Customer"));
  for (const path of Object.keys(OWN_ENTITIES)) await rm(join(root, path));
  await mkdir(join(root, "src/services/payments"));
  await writeFile(imported, source);
  return root;
}

/** The newest migration file. */
async function newestMigration(root: string): Promise<string> {
  const folder = join(root, "src/services/database/migrations");
  const files = (await readdir(folder)).filter((file) => file.endsWith(".ts")).sort();
  return readFile(join(folder, files.at(-1)!), "utf8");
}

for (const dialect of DIALECTS) {
  test(`${dialect.name}: without --adopt-tables, the import's tables are made beside the kept ones`, async () => {
    const root = await keptTables(dialect);
    const created = await migrate(dialect, root, "create", "--name", "imported");
    expect(created.code, created.output).toBe(0);
    expect(created.output).toContain(
      "It creates payments_payments, payments_refunds beside payments, refunds, which keep their rows and are left in place.",
    );
    expect(await newestMigration(root)).not.toMatch(/drop table[^;]*`(?:payments|refunds)`/u);
    const up = await migrate(dialect, root, "up");
    expect(up.code, `${up.output}\n${await newestMigration(root)}`).toBe(0);
    expect(await dialect.query(root, "select order_id from payments")).toEqual([
      { order_id: "o-1" },
    ]);
    expect(await count(dialect, root, "payments_payments")).toBe(0);
  }, 300_000);

  test(`${dialect.name}: --adopt-tables renames the kept tables, and again after a folder rename`, async () => {
    const root = await keptTables(dialect);
    const created = await migrate(dialect, root, "create", "--name", "adopt", "--adopt-tables");
    expect(created.code, created.output).toBe(0);
    expect(created.output).toContain(
      "It renames payments to payments_payments, refunds to payments_refunds, keeping their rows.",
    );
    const up = await migrate(dialect, root, "up");
    expect(up.code, up.output).toBe(0);
    const rows =
      "select p.order_id, r.amount from payments_payments p join payments_refunds r on r.payment_id = p.id";
    expect(await dialect.query(root, rows)).toEqual([{ order_id: "o-1", amount: 2 }]);
    // The renamed tables, indexes and keys match the entities: no drift.
    const drift = await migrate(dialect, root, "status", "--check");
    expect(drift.code, drift.output).toBe(0);
    const checked = await cli(root, "check");
    expect(checked.code, checked.output).toBe(0);
    // `down` gives the tables their names back.
    expect((await migrate(dialect, root, "down")).code).toBe(0);
    expect(await dialect.query(root, "select order_id from payments")).toEqual([
      { order_id: "o-1" },
    ]);
    expect((await migrate(dialect, root, "up")).code).toBe(0);

    // The import's folder is renamed from payments to billing.
    await rename(join(root, "src/services/payments"), join(root, "src/services/billing"));
    const billing = join(root, "src/services/billing/service.ts");
    await writeFile(
      billing,
      (await readFile(billing, "utf8")).replace("export const payments", "export const billing"),
    );
    for (const file of ["report", "tamper"]) {
      const path = join(root, `src/services/shop/functions/${file}.function.ts`);
      await writeFile(
        path,
        (await readFile(path, "utf8")).replace("paymentsPayments", "billingPayments"),
      );
    }
    const moved = await migrate(dialect, root, "create", "--name", "billing", "--adopt-tables");
    expect(moved.code, moved.output).toBe(0);
    expect(moved.output).toContain(
      "It renames payments_payments to billing_payments, payments_refunds to billing_refunds, keeping their rows.",
    );
    expect((await migrate(dialect, root, "up")).code).toBe(0);
    const movedDrift = await migrate(dialect, root, "status", "--check");
    expect(movedDrift.code, movedDrift.output).toBe(0);
    expect(await dialect.query(root, rows.replaceAll("payments_", "billing_"))).toEqual([
      { order_id: "o-1", amount: 2 },
    ]);
  }, 300_000);
}
