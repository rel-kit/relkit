/**
 * Sibling exports (design D18; tasks 6.1 and 6.2): the package exports `plans` beside
 * `moyasar`, and `plans` calls `moyasar.status` and raises `moyasar.declined` by the package's
 * names. The contract records the sibling, and an application that imports both reaches the sibling
 * through the folder that imports it: the only one, or the one `services` names when several do. An
 * application that imports no `moyasar`, or names a folder that does not, stops with
 * `RELKIT_SERVICE_IMPORT_SIBLING_MISSING`.
 */
import { expect, test } from "bun:test";
import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createTestApplication, type TestApplication } from "../../packages/testing/src/index.ts";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { builtPackage, cli, importingApp, load } from "./imported-service-fixture.ts";

registerCommandCleanup();

type Target = Parameters<TestApplication["runtime"]["invoke"]>[0];
type Config = { default: Parameters<typeof createTestApplication>[0] };

const ENV = { MOYASAR_SECRET_KEY: "sk_test_4242" };

/** Copies an overlay of `tests/fixtures/imports` over a project copy. */
function overlay(root: string, fixture: string): Promise<void> {
  return cp(join("tests/fixtures/imports", fixture), root, { recursive: true });
}

/** The fixture package with `plans` beside `moyasar`, built. */
function siblingPackage(): Promise<string> {
  return builtPackage("import-package", (root) => overlay(root, "sibling-package"));
}

/** Calls `billing.subscribe` in a prepared application. */
async function subscribe(root: string, plan: string, env: object = ENV): Promise<unknown> {
  const config = await load<Config>(root, "relkit.config.ts");
  const app = await createTestApplication(config.default, {
    projectRoot: root,
    fakes: "all",
    env,
  } as never);
  try {
    const { billing } = await load<Record<string, Record<string, Target>>>(
      root,
      "src/services/billing/service.ts",
    );
    return await app.runtime.invoke(billing!["function:subscribe"]!, { plan } as never).then(
      (output) => output,
      (error: unknown) => ({ failed: (error as { readonly code?: string }).code }),
    );
  } finally {
    await app.close();
  }
}

test("a sibling is called through the one folder that imports it", async () => {
  const packageRoot = await siblingPackage();
  const contract = JSON.parse(
    await readFile(join(packageRoot, ".relkit/generated/contract.json"), "utf8"),
  ) as Record<string, { readonly siblings: readonly string[] }>;
  expect(contract["plans"]!.siblings).toEqual(["moyasar"]);
  expect(contract["moyasar"]!.siblings).toEqual([]);

  const root = await importingApp(packageRoot);
  await overlay(root, "sibling-app");
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  const graph = await readFile(join(root, ".relkit/generated/application.graph.json"), "utf8");
  // The package's `moyasar.status` is the application's `payments.status`.
  expect(graph).toContain(
    '{"from":"billing.subscribe","kind":"calls-function","to":"payments.status"}',
  );
  expect(await subscribe(root, "pro")).toEqual({ plan: "pro", currency: "SAR" });
  expect(await subscribe(root, "none")).toEqual({ failed: "payments.declined" });
}, 240_000);

test("a sibling no folder imports, or a folder that does not import it, stops the check", async () => {
  const packageRoot = await siblingPackage();
  const root = await importingApp(packageRoot, "import-none");
  // An application with no import pays nothing: no binding of siblings, no folders in its types.
  const plain = await cli(root, "dev", "--prepare");
  expect(plain.code, plain.output).toBe(0);
  const generated = join(root, ".relkit/generated");
  expect(await readdir(generated)).toContain("context-registry.d.ts");
  for (const file of await readdir(generated))
    if (file.endsWith(".ts"))
      expect(await readFile(join(generated, file), "utf8")).not.toMatch(
        /bindImportSiblings|ImportedFolders/u,
      );
  await overlay(root, "sibling-app");
  const missing = await cli(root, "check");
  expect(missing.code).not.toBe(0);
  expect(missing.output).toContain("RELKIT_SERVICE_IMPORT_SIBLING_MISSING");
  expect(missing.output).toContain("no folder of this application imports moyasar");

  const named = await importingApp(packageRoot);
  await overlay(named, "sibling-app");
  const service = join(named, "src/services/billing/service.ts");
  await writeFile(
    service,
    (await readFile(service, "utf8")).replace(
      "importService(plans)",
      'importService(plans, { services: { moyasar: "shop" } })',
    ),
  );
  // A second import of plans that is right: the error stays with the folder that has it.
  await mkdir(join(named, "src/services/academy"), { recursive: true });
  await writeFile(
    join(named, "src/services/academy/service.ts"),
    `import { plans } from "@acme/moyasar";
import { importService } from "relkit/services";

export const academy = importService(plans);
`,
  );
  const wrong = await cli(named, "check");
  expect(wrong.code).not.toBe(0);
  expect(wrong.output).toContain("RELKIT_SERVICE_IMPORT_SIBLING_MISSING");
  expect(wrong.output).toContain("services.moyasar names shop");
  expect(wrong.output).toContain("src/services/billing/service.ts");
  expect(wrong.output).not.toContain("src/services/academy/service.ts");
}, 240_000);

test("with two imports of the sibling, services chooses one", async () => {
  const packageRoot = await siblingPackage();
  const root = await importingApp(packageRoot);
  await overlay(root, "sibling-app");
  await mkdir(join(root, "src/services/payments-eu"), { recursive: true });
  await writeFile(
    join(root, "src/services/payments-eu/service.ts"),
    `import { moyasar } from "@acme/moyasar";
import { envVar } from "relkit/config";
import { importService } from "relkit/services";

export const paymentsEu = importService(moyasar, {
  props: { currency: "EUR", callbackUrl: "https://shop.example.com/eu" },
  hooks: { getCustomer: { handler: async ({ orderId }) => ({ email: \`\${orderId}@eu.example.com\` }) } },
  env: { MOYASAR_SECRET_KEY: envVar.secret("MOYASAR_EU_KEY") },
});
`,
  );
  const unchosen = await cli(root, "check");
  expect(unchosen.code).not.toBe(0);
  expect(unchosen.output).toContain("services.moyasar");
  expect(unchosen.output).toContain("payments and paymentsEu each import moyasar");

  const service = join(root, "src/services/billing/service.ts");
  await writeFile(
    service,
    (await readFile(service, "utf8")).replace(
      "importService(plans)",
      'importService(plans, { services: { moyasar: "payments-eu" } })',
    ),
  );
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  expect(await subscribe(root, "pro", { ...ENV, MOYASAR_EU_KEY: "sk_eu_1111" })).toEqual({
    plan: "pro",
    currency: "EUR",
  });
}, 240_000);
