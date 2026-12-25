/**
 * The types of an import's members (Labs): the generated registry types each one from the export, so
 * a wrong input to an imported function, or to a hook, is a type error in the application. An import
 * whose hook reaches one of its own functions keeps its types, and a package built before its
 * declaration named the members still type-checks.
 */
import { expect, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { builtPackage, cli, importingApp, typecheck } from "./imported-service-fixture.ts";

registerCommandCleanup();

/** An application function that calls the import with right and wrong input. */
const PROBE = `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const probe = defineFunction({
  input: s.object({}),
  output: s.string(),
  dependencies: {
    functions: ["payments.charge", "payments.getCustomer"],
    cache: ["payments.idempotency"],
  },
  handler: async (_input, context) => {
    const { charge, getCustomer } = context.functions.payments;
    const paid = await charge({ orderId: "o-1", amount: 5 });
    const reference: string = paid.reference;
    // @ts-expect-error The function has no such field.
    await charge({ orderId: "o-1", amount: 5, amonut: 5 });
    // @ts-expect-error The amount is a number.
    await charge({ orderId: "o-1", amount: "5" });
    // @ts-expect-error The output has no such field.
    void paid.refrence;
    const { email } = await getCustomer({ orderId: "o-1" });
    // @ts-expect-error A hook takes the input of its schema.
    await getCustomer({ order: "o-1" });
    const kept: string | undefined = await context.cache.payments.idempotency.get("o-1");
    // @ts-expect-error The cache holds strings.
    await context.cache.payments.idempotency.set("o-1", 1);
    return [reference, email, kept].join();
  },
});
`;

/** The function the import's hook calls, which itself calls the import. */
const CUSTOMER_OF = `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const customerOf = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({ email: s.string() }),
  dependencies: { functions: ["payments.lookup"] },
  handler: async ({ orderId }, context) => {
    const { reference } = await context.functions.payments.lookup({ orderId });
    return { email: \`\${reference}@shop.example.com\` };
  },
});
`;

/** The application prepared with the built package. */
async function prepared(packageRoot: string, change?: (root: string) => Promise<void>) {
  const root = await importingApp(packageRoot);
  await change?.(root);

  const result = await cli(root, "dev", "--prepare");
  expect(result.code, result.output).toBe(0);
  return root;
}

test("an imported member has the types of its export", async () => {
  const root = await prepared(await builtPackage());
  await writeFile(join(root, "probe.ts"), PROBE);

  const checked = await typecheck(root, "probe.ts");
  expect(checked.code, checked.output).toBe(0);
}, 180_000);

test("a hook that reaches its own import keeps the types", async () => {
  const root = await prepared(await builtPackage(), (app) =>
    writeFile(join(app, "src/services/shop/functions/customer-of.function.ts"), CUSTOMER_OF),
  );
  await writeFile(join(root, "probe.ts"), PROBE);

  const checked = await typecheck(root, "probe.ts");
  expect(checked.code, checked.output).toBe(0);
}, 180_000);

/** Each way `service.ts` can import the export, by what replaces its import and its argument. */
const FORMS = {
  "an alias": ['import { moyasar as pay } from "@acme/moyasar";', "pay"],
  "a default import": ['import moyasar from "@acme/moyasar";', "moyasar"],
  "a named default": ['import { default as pay } from "@acme/moyasar";', "pay"],
  "a namespace": ['import * as acme from "@acme/moyasar";', "acme.moyasar"],
  "a namespace's default": ['import * as acme from "@acme/moyasar";', "acme.default"],
} as const;

test("a hook that reaches its import keeps the types however service.ts imports the export", async () => {
  const packageRoot = await builtPackage();
  for (const file of ["dist/index.js", "dist/index.d.ts"]) {
    const index = join(packageRoot, file);
    const built = await readFile(index, "utf8");
    await writeFile(index, `${built}\nexport { moyasar as default } from "@acme/moyasar";\n`);
  }
  for (const [form, [statement, argument]] of Object.entries(FORMS)) {
    const root = await prepared(packageRoot, async (app) => {
      await writeFile(
        join(app, "src/services/shop/functions/customer-of.function.ts"),
        CUSTOMER_OF,
      );
      const service = join(app, "src/services/payments/service.ts");
      const source = await readFile(service, "utf8");
      const changed = source
        .replace('import { moyasar } from "@acme/moyasar";', statement)
        .replace("importService(moyasar,", `importService(${argument},`);
      expect(changed, form).not.toBe(source);
      await writeFile(service, changed);
    });
    await writeFile(join(root, "probe.ts"), PROBE);

    const checked = await typecheck(root, "probe.ts");
    expect(checked.code, `${form}: ${checked.output}`).toBe(0);
  }
}, 300_000);

test("a package built before its declaration named the members type-checks", async () => {
  const packageRoot = await builtPackage();
  const declaration = join(packageRoot, "dist/services/moyasar/export.d.ts");
  const built = await readFile(declaration, "utf8");
  const earlier = built.replace(/ & \{ readonly "~members"\?: \{[\s\S]*\} \};/u, ";");
  expect(earlier).not.toBe(built);

  await writeFile(declaration, earlier);
  const root = await prepared(packageRoot);
  const checked = await typecheck(root);
  expect(checked.code, checked.output).toBe(0);
}, 180_000);
