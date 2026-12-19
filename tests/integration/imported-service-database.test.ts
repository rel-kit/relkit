/**
 * The entities of an imported service (design D13 and D14; tasks 5.2 to 5.4): the check adds them to
 * the application's database under the import's prefix, beside an application entity of the same
 * name; the package writes its own tables through its own accessors and sees no other table; the
 * application and its hooks read them and may not write them, at run time and in their types; and
 * a table the application already uses stops the check.
 */
import { expect, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createTestApplication, type TestApplication } from "../../packages/testing/src/index.ts";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { TSCONFIG } from "../compiler/library-build-fixture.ts";
import { builtPackage, cli, importingApp, load } from "./imported-service-fixture.ts";

registerCommandCleanup();

type Target = Parameters<TestApplication["runtime"]["invoke"]>[0];

interface EntityNode {
  readonly name: string;
  readonly entity: string;
  readonly table: string;
  readonly imported?: object;
}

test("an import's entities live under its prefix, and the application only reads them", async () => {
  const root = await importingApp(await builtPackage("entities-package"), "import-entities-app");
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  const graph = JSON.parse(
    await readFile(join(root, ".relkit/generated/application.graph.json"), "utf8"),
  ) as {
    readonly nodes: readonly {
      readonly id: string;
      readonly capability?: { readonly entities?: readonly EntityNode[] };
    }[];
  };
  const entities = graph.nodes.find((node) => node.id === "database")?.capability?.entities ?? [];
  expect(entities.map(({ name, entity, table }) => ({ name, entity, table }))).toEqual([
    { name: "customers", entity: "Customer", table: "customers" },
    { name: "payments", entity: "Payment", table: "payments" },
    { name: "paymentsPayments", entity: "PaymentsPayment", table: "payments_payments" },
    { name: "paymentsRefunds", entity: "PaymentsRefund", table: "payments_refunds" },
  ]);
  expect(entities.find((node) => node.name === "paymentsRefunds")?.imported).toEqual({
    service: "payments",
    package: "@acme/moyasar",
    version: "1.2.0",
    key: "refunds",
    // The relation's key column too, so a pending migration names it.
    columns: ["id", "amount", "payment_id"],
  });
  const registry = await readFile(join(root, ".relkit/generated/context-registry.d.ts"), "utf8");
  expect(registry).toContain('readonly "paymentsPayments": { readonly entity:');

  const config = await load<{ default: Parameters<typeof createTestApplication>[0] }>(
    root,
    "relkit.config.ts",
  );
  const app = await createTestApplication(config.default, { projectRoot: root, fakes: "all" });
  try {
    const shop = async (word: string) =>
      (await load<Record<string, Target>>(root, `src/services/shop/functions/${word}.function.ts`))[
        word
      ]!;
    const { payments } = await load<Record<string, Record<string, Target>>>(
      root,
      "src/services/payments/service.ts",
    );
    const run = (target: Target, input: object) => app.runtime.invoke(target, input as never);
    await run(await shop("register"), { orderId: "o-1", email: "buyer@shop.example.com" });
    // The package writes its own table; its hook runs as application code and reads the
    // application's customers.
    const recorded = (await run(payments!["function:record"]!, { orderId: "o-1", amount: 5 })) as {
      readonly id: number;
      readonly email: string;
    };
    expect(recorded.email).toBe("buyer@shop.example.com");
    // A relation between the export's own entities reaches the prefixed table.
    expect(await run(payments!["function:refund"]!, { payment: recorded.id, amount: 2 })).toEqual({
      refunded: 1,
    });
    // Inside the import, the database holds the package's own accessors only.
    expect(await run(payments!["function:list"]!, {})).toEqual({
      orders: ["o-1"],
      accessors: ["payments", "refunds"],
    });
    // The application reads the import's table under the prefixed accessor.
    expect(await run(await shop("report"), {})).toEqual({ orders: ["o-1"], total: 5 });
    // A write by an application function or a hook is denied, and nothing is written.
    expect(await run(await shop("tamper"), { id: recorded.id })).toEqual({
      code: "RELKIT_SERVICE_IMPORT_WRITE_DENIED",
    });
    expect(await run(payments!["function:record"]!, { orderId: "tamper", amount: 1 })).toEqual({
      id: 2,
      email: "RELKIT_SERVICE_IMPORT_WRITE_DENIED",
    });
    // Only the package's own row of 1 is added: the hook's row of 100 and the update never ran.
    expect(await run(await shop("report"), {})).toEqual({ orders: ["o-1", "tamper"], total: 6 });
  } finally {
    await app.close();
  }
}, 180_000);

test("an imported table the application already uses stops the check", async () => {
  const root = await importingApp(await builtPackage("entities-package"), "import-entities-app");
  await writeFile(
    join(root, "src/services/database/entities/payment.entity.ts"),
    `import { defineEntity } from "relkit/database";

export const Payment = defineEntity("Payment", (t) => ({ id: t.id(), note: t.string() }), {
  table: "payments_payments",
});
`,
  );
  const checked = await cli(root, "check");
  expect(checked.code).not.toBe(0);
  expect(checked.output).toContain("RELKIT_SERVICE_IMPORT_CONFLICT");
  expect(checked.output).toContain(
    "The table payments_payments of the import payments is already taken by the entity Payment.",
  );
  expect(checked.output).toContain("src/services/paymentsImported/service.ts");
}, 180_000);

/** An application function that reads an imported entity, and may not write it. */
const PROBE = `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const probe = defineFunction({
  input: s.object({}),
  output: s.object({ amount: s.number() }),
  dependencies: { databases: ["database"] },
  handler: async (_input, context) => {
    const rows = await context.database.paymentsPayments.findMany({ limit: 1 });
    // @ts-expect-error The application only reads an imported entity.
    await context.database.paymentsPayments.insert({ data: { orderId: "o", amount: 1, email: "e" } });
    return { amount: rows[0]?.amount ?? 0 };
  },
});
`;

test("the application's accessors of an import's entities are typed, and read only", async () => {
  const root = await importingApp(await builtPackage("entities-package"), "import-entities-app");
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  await writeFile(join(root, "probe.ts"), PROBE);
  await writeFile(
    join(root, "tsconfig.json"),
    JSON.stringify({
      ...TSCONFIG,
      include: [...TSCONFIG.include, "probe.ts", ".relkit/generated/context-registry.d.ts"],
    }),
  );
  const compiler = join(import.meta.dir, "../../node_modules/typescript/bin/tsc");
  const child = Bun.spawn(
    [process.execPath, compiler, "-p", "tsconfig.json", "--pretty", "false"],
    {
      cwd: root,
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const output = await new Response(child.stdout).text();
  expect(await child.exited, output).toBe(0);
}, 180_000);
