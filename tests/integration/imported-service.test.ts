/**
 * An imported service at run time (design D8, D9; tasks 3.4 and 3.5): after `relkit dev --prepare`,
 * an application function calls the import's function by the folder's name, the import's nested call
 * and cache resolve under that name while the package's code reads its own, and the package's error
 * reaches the caller as `payments.declined`. Every node of the import records its package, and a
 * package installed but not imported adds nothing (tasks 3.3).
 */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createTestApplication, type TestApplication } from "../../packages/testing/src/index.ts";
import { copyProject, registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { builtPackage, cli, importingApp, load } from "./imported-service-fixture.ts";

registerCommandCleanup();

type Target = Parameters<TestApplication["runtime"]["invoke"]>[0];

test("an import runs under its folder's names", async () => {
  const root = await importingApp(await builtPackage());
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  const graph = JSON.parse(
    await readFile(join(root, ".relkit/generated/application.graph.json"), "utf8"),
  ) as { readonly nodes: readonly { readonly id: string; readonly kind: string }[] };
  expect(graph.nodes.map((node) => node.id)).toEqual(
    expect.arrayContaining(["payments.charge", "payments.lookup", "payments.idempotency"]),
  );
  // The package's own names add nothing to the application.
  expect(graph.nodes.filter((node) => node.id.includes("moyasar"))).toEqual([]);
  // Each node of the import records where it comes from.
  // Each node keeps the name it has in the package.
  const provenance = (packageName: string) => ({
    package: "@acme/moyasar",
    version: "1.2.0",
    export: "moyasar",
    packageName,
  });
  expect(graph.nodes.filter((node) => node.id.startsWith("payments."))).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: "payments.charge",
        kind: "function",
        import: provenance("moyasar.charge"),
      }),
      expect.objectContaining({
        id: "payments.idempotency",
        kind: "cache",
        import: provenance("moyasar.idempotency"),
      }),
      expect.objectContaining({
        id: "payments.getCustomer",
        kind: "function",
        import: provenance("moyasar.getCustomer"),
      }),
    ]),
  );
  expect(graph.nodes.filter((node) => node.id.startsWith("shop.") && "import" in node)).toEqual([]);
  const config = await load<{ default: Parameters<typeof createTestApplication>[0] }>(
    root,
    "relkit.config.ts",
  );
  const app = await createTestApplication(config.default, {
    projectRoot: root,
    fakes: "all",
    env: { MOYASAR_SECRET_KEY: "sk_test_4242" },
  });
  try {
    const { checkout } = await load<Record<string, Target>>(
      root,
      "src/services/shop/functions/checkout.function.ts",
    );
    const { payments } = await load<Record<string, Record<string, Target>>>(
      root,
      "src/services/payments/service.ts",
    );
    // The application calls the import's function by its folder's name; the nested call and the
    // cache resolve under that name.
    expect(await app.runtime.invoke(checkout!, { orderId: "o-1", amount: 5 } as never)).toEqual({
      reference: "pay_o-1",
      email: "o-1@shop.example.com",
    });
    // Props carry the schema's default; the hook without an implementation runs its default.
    expect(
      await app.runtime.invoke(payments!["function:charge"]!, {
        orderId: "o-3",
        amount: 7,
      } as never),
    ).toMatchObject({ amount: "7 SAR", line: "Payment for o-3" });
    // The package raises its own error, and the caller receives the import's.
    await expect(
      app.runtime.invoke(payments!["function:charge"]!, { orderId: "o-2", amount: 0 } as never),
    ).rejects.toMatchObject({ code: "payments.declined" });
  } finally {
    await app.close();
  }
}, 180_000);

test("a package installed and not imported adds nothing", async () => {
  const packageRoot = await builtPackage();
  const graphOf = async (root: string) => {
    const prepared = await cli(root, "dev", "--prepare");
    expect(prepared.code, prepared.output).toBe(0);
    return readFile(join(root, ".relkit/generated/application.graph.json"), "utf8");
  };
  const plain = await graphOf(await copyProject("tests/compiler/fixtures/import-none"));
  const installed = await graphOf(await importingApp(packageRoot, "import-none"));
  expect(installed).toBe(plain);
}, 180_000);
