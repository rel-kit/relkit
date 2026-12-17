/**
 * Two imports of one export (design D8 and D13; task 6.3), on SQLite and, with
 * `RELKIT_TEST_POSTGRES_URL`, on Postgres: `payments` and `payments-eu` mount `moyasar` on one
 * database service with different props and hooks. Each gets its own prefixed tables, migrated by
 * one `relkit db migrate create`, its own cache keys, its own route and, on Postgres, its own job; the variable
 * both read stops the check until one import renames it.
 */
import { expect, test } from "bun:test";
import { cp, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createTestApplication, type TestApplication } from "../../packages/testing/src/index.ts";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { DIALECTS, migrate, type Dialect } from "./imported-service-dialects.ts";
import { builtPackage, cli, importingApp, load } from "./imported-service-fixture.ts";

registerCommandCleanup();

type Target = Parameters<TestApplication["runtime"]["invoke"]>[0];
type Services = Record<string, Record<string, Target>>;

const SECRETS = { MOYASAR_SECRET_KEY: "sk_test_4242", MOYASAR_EU_SECRET_KEY: "sk_test_9999" };
const TABLES = [
  "payments_payments",
  "payments_refunds",
  "payments_eu_payments",
  "payments_eu_refunds",
];

/**
 * The application with both imports, on a package that has props and a cache, and on Postgres a
 * job: a job needs a job service or a Postgres database.
 */
async function twice(dialect: Dialect): Promise<string> {
  const packageRoot = await builtPackage("entities-package", async (root) => {
    await cp("tests/fixtures/imports/twice-package", root, { recursive: true });
    if (dialect.name === "postgres")
      await cp("tests/fixtures/imports/twice-job", root, { recursive: true });
  });
  const root = await importingApp(packageRoot, "import-entities-app");
  await cp("tests/fixtures/imports/twice-app", root, { recursive: true });
  const payments = join(root, "src/services/payments/service.ts");
  await writeFile(
    payments,
    (await readFile(payments, "utf8")).replace(
      "importService(moyasar, {",
      'importService(moyasar, {\n  props: { currency: "SAR" },',
    ),
  );
  return root;
}

/** Renames the variable the second import reads. */
async function renameEuSecret(root: string): Promise<void> {
  const service = join(root, "src/services/payments-eu/service.ts");
  const source = await readFile(service, "utf8");
  await writeFile(
    service,
    source
      .replace(
        'import { importService } from "relkit/services";',
        'import { envVar } from "relkit/config";\nimport { importService } from "relkit/services";',
      )
      .replace(
        'props: { currency: "EUR" },',
        'props: { currency: "EUR" },\n  env: { MOYASAR_SECRET_KEY: envVar.secret("MOYASAR_EU_SECRET_KEY") },',
      ),
  );
}

for (const dialect of DIALECTS)
  test(`${dialect.name}: two imports of one export keep their own tables, cache, job and route`, async () => {
    const root = await twice(dialect);
    const env = { ...(await dialect.prepare(root)), ...SECRETS };

    // Both imports read MOYASAR_SECRET_KEY until one names its own variable.
    const shared = await cli(root, "check");
    expect(shared.code).not.toBe(0);
    expect(shared.output).toContain("MOYASAR_SECRET_KEY");
    expect(shared.output).toContain("RELKIT_SERVICE_IMPORT_CONFLICT");
    await renameEuSecret(root);

    const created = await migrate(root, env, "create", "--name", "imports");
    expect(created.code, created.output).toBe(0);
    const folder = join(root, "src/services/database/migrations");
    const files = (await readdir(folder)).filter((file) => file.endsWith(".ts"));
    const migration = await readFile(join(folder, files.sort().at(-1)!), "utf8");
    for (const table of TABLES) expect(migration).toContain(table);
    const up = await migrate(root, env, "up");
    expect(up.code, up.output).toBe(0);
    for (const table of TABLES)
      expect(await dialect.query(root, `select count(*) as n from ${table}`)).toHaveLength(1);
    const prepared = await cli(root, "dev", "--prepare");
    expect(prepared.code, prepared.output).toBe(0);

    const graph = await readFile(join(root, ".relkit/generated/application.graph.json"), "utf8");
    for (const id of [
      '"id":"payments.receipts"',
      '"id":"paymentsEu.receipts"',
      '"targetFunctionId":"payments.list"',
      '"targetFunctionId":"paymentsEu.list"',
      ...(dialect.name === "postgres"
        ? [
            '"id":"job.payments.settle"',
            '"id":"job.paymentsEu.settle"',
            '"name":"paymentsSettle"',
            '"name":"paymentsEuSettle"',
          ]
        : []),
    ])
      expect(graph).toContain(id);

    const config = await load<{ default: Parameters<typeof createTestApplication>[0] }>(
      root,
      "relkit.config.ts",
    );
    const app = await createTestApplication(config.default, {
      projectRoot: root,
      fakes: "all",
      env,
    } as never);
    try {
      const { payments } = await load<Services>(root, "src/services/payments/service.ts");
      const { paymentsEu } = await load<Services>(root, "src/services/payments-eu/service.ts");
      const run = (service: Record<string, Target>, word: string, input: object = {}) =>
        app.runtime.invoke(service[`function:${word}`]!, input as never);
      // Each reads its own props and variable.
      expect(await run(payments!, "settings")).toEqual({ currency: "SAR", key: "4242" });
      expect(await run(paymentsEu!, "settings")).toEqual({ currency: "EUR", key: "9999" });
      // Each runs its own hook and writes its own table.
      expect(await run(paymentsEu!, "record", { orderId: "e-1", amount: 3 })).toEqual({
        id: 1,
        email: "e-1@eu.example.com",
      });
      expect(await run(payments!, "list")).toEqual({
        orders: [],
        accessors: ["payments", "refunds"],
      });
      expect(await run(paymentsEu!, "list")).toEqual({
        orders: ["e-1"],
        accessors: ["payments", "refunds"],
      });
      // Each has its own cache keys.
      await run(payments!, "remember", { orderId: "o-1", receipt: "r-sa" });
      expect(await run(payments!, "recall", { orderId: "o-1" })).toEqual({ receipt: "r-sa" });
      expect(await run(paymentsEu!, "recall", { orderId: "o-1" })).toEqual({ receipt: "none" });
    } finally {
      await app.close();
    }
  }, 300_000);
