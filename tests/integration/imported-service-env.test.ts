/**
 * The variables and names of an import (design D12 and D17; tasks 3.10 and 3.11): a rename reads the
 * package's variable from the application's name for it, a missing secret stops startup naming the
 * import, and a variable or member name the import shares with the application stops the check and
 * startup with both owners and the fix.
 */
import { expect, test } from "bun:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createTestApplication, type TestApplication } from "../../packages/testing/src/index.ts";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { builtPackage, cli, importingApp, load } from "./imported-service-fixture.ts";

registerCommandCleanup();

type Target = Parameters<TestApplication["runtime"]["invoke"]>[0];
type Config = { default: Parameters<typeof createTestApplication>[0] };

/** Rewrites a file of an application copy. */
async function edit(root: string, path: string, change: (text: string) => string): Promise<void> {
  const file = join(root, path);
  await writeFile(file, change(await readFile(file, "utf8")));
}

test("an import's variables join the application's under the importer's names", async () => {
  const packageRoot = await builtPackage();
  const root = await importingApp(packageRoot);
  await edit(root, "src/services/payments/service.ts", (text) =>
    text
      .replace(
        'import { importService } from "relkit/services";',
        'import { envVar } from "relkit/config";\nimport { importService } from "relkit/services";',
      )
      .replace(
        "importService(moyasar, {",
        'importService(moyasar, {\n  env: { MOYASAR_SECRET_KEY: envVar.secret("MOYASAR_LIVE_KEY") },',
      ),
  );
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  const config = await load<Config>(root, "relkit.config.ts");
  const { payments } = await load<Record<string, Record<string, Target>>>(
    root,
    "src/services/payments/service.ts",
  );

  // A missing secret stops startup, and the message names the import.
  const missing = await createTestApplication(config.default, {
    projectRoot: root,
    fakes: "all",
  }).then(
    () => undefined,
    (error: unknown) => String((error as Error).message ?? error),
  );
  expect(missing).toContain("MOYASAR_LIVE_KEY");
  expect(missing).toContain("@acme/moyasar");

  const app = await createTestApplication(config.default, {
    projectRoot: root,
    fakes: "all",
    env: { MOYASAR_LIVE_KEY: "sk_live_9999" },
  } as never);
  try {
    // The package reads MOYASAR_SECRET_KEY, which the application supplies as MOYASAR_LIVE_KEY.
    expect(
      await app.runtime.invoke(payments!["function:charge"]!, {
        orderId: "o-1",
        amount: 5,
      } as never),
    ).toMatchObject({ key: "9999" });
  } finally {
    await app.close();
  }
}, 180_000);

test("a variable or a name shared with the application stops the check", async () => {
  const packageRoot = await builtPackage();

  const variable = await importingApp(packageRoot);
  // Prepared before the clash, so startup reads a manifest that holds the import.
  const prepared = await cli(variable, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  await edit(variable, "relkit.config.ts", (text) =>
    text.replace(
      'SHOP_NAME: envVar.string().default("Acme")',
      'SHOP_NAME: envVar.string().default("Acme"), MOYASAR_SECRET_KEY: envVar.secret()',
    ),
  );
  // Startup refuses the clash, and so does the check.
  // The prepare above loaded relkit.config.ts in this process, so the edited text loads from a copy.
  const edited = join(variable, "relkit.edited.ts");
  await writeFile(edited, await readFile(join(variable, "relkit.config.ts"), "utf8"));
  const config = (await import(pathToFileURL(edited).href)) as Config;
  await expect(
    createTestApplication(config.default, {
      projectRoot: variable,
      fakes: "all",
      env: { MOYASAR_SECRET_KEY: "sk_test_4242" },
    } as never),
  ).rejects.toMatchObject({ code: "RELKIT_SERVICE_IMPORT_CONFLICT" });

  const shared = await cli(variable, "check");
  expect(shared.code).not.toBe(0);
  expect(shared.output).toContain("RELKIT_SERVICE_IMPORT_CONFLICT");
  expect(shared.output).toContain("MOYASAR_SECRET_KEY belongs to both relkit.config.ts");
  expect(shared.output).toContain('envVar.secret("PAYMENTS_MOYASAR_SECRET_KEY")');

  const member = await importingApp(packageRoot);
  await mkdir(join(member, "src/services/payments/functions"), { recursive: true });
  await writeFile(
    join(member, "src/services/payments/functions/charge.function.ts"),
    `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const charge = defineFunction({
  input: s.object({}),
  output: s.object({}),
  handler: async () => ({}),
});
`,
  );
  const name = await cli(member, "check");
  expect(name.code).not.toBe(0);
  expect(name.output).toContain("RELKIT_SERVICE_IMPORT_CONFLICT");
  expect(name.output).toContain("payments.charge belongs to both the import of @acme/moyasar");
  expect(name.output).toContain("src/services/payments/functions/charge.function.ts");
}, 240_000);
