/**
 * Props and hooks of an imported service in an application's tests (design D21): the import's own
 * props and hook implementation apply when the test gives nothing; `props` and `clients.hooks` of
 * `invokeFunction`, and `props` and `hooks` of `createTestApplication`, replace them under the
 * application's service name; an invalid prop fails with `RELKIT_SERVICE_IMPORT_PROPS_INVALID`.
 */
import { afterEach, expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineEnv } from "relkit/config";
import { defineFunction } from "relkit/functions";
import { bindDescriptorIdentity } from "relkit/host";
import { s } from "relkit/schema";
import {
  attachExportMembers,
  defineService,
  exportService,
  importService,
  importedMembersOf,
} from "relkit/services";
import { createTestApplication, type TestApplication } from "../../src/application.js";
import { invokeFunction } from "../../src/invoke-function.js";

/** The context the package's `charge` reads, in the package's names. */
interface MoyasarContext {
  readonly props: { readonly currency: string };
  readonly hooks: {
    readonly moyasar: {
      readonly getCustomer: (input: { readonly orderId: string }) => Promise<string>;
    };
  };
}

const charge = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.string(),
  dependencies: { hooks: ["moyasar.getCustomer"] } as never,
  handler: async ({ orderId }, context) => {
    const { props, hooks } = context as unknown as MoyasarContext;
    return `${props.currency}:${await hooks.moyasar.getCustomer({ orderId })}`;
  },
});
// The package as `relkit build` leaves it: an export with its members attached.
const exported = attachExportMembers(
  exportService(defineService({ functions: ["moyasar.charge"] as never }), {
    props: s.object({ currency: s.string().default("SAR"), sandbox: s.boolean() }),
    hooks: {
      getCustomer: exportService.hook({
        description: "The customer of an order.",
        input: s.object({ orderId: s.string() }),
        output: s.string(),
      }),
    },
  }),
  [{ name: "moyasar.charge", kind: "function", module: { charge } }],
);
// The application's `src/services/payments/service.ts`, bound as the generated manifest binds it.
const payments = importService(exported, {
  props: { sandbox: true },
  hooks: { getCustomer: { handler: async ({ orderId }: { orderId: string }) => `app:${orderId}` } },
} as never);
bindDescriptorIdentity(payments, "payments");
const members = importedMembersOf(payments, "payments");
for (const member of members) bindDescriptorIdentity(member.descriptor, member.name);
const paymentsCharge = members.find((member) => member.name === "payments.charge")!
  .descriptor as typeof charge;

const fromTest = async ({ orderId }: { readonly orderId: string }) => `test:${orderId}`;
let root: string | undefined;
let application: TestApplication | undefined;

afterEach(async () => {
  await application?.close();
  application = undefined;
  if (root !== undefined) await rm(root, { recursive: true, force: true });
  root = undefined;
});

test("the import's props and hook implementation apply when the test gives nothing", async () => {
  expect(await invokeFunction(paymentsCharge, { orderId: "o1" })).toBe("SAR:app:o1");
});

test("props replace the import's props with invokeFunction", async () => {
  expect(
    // #region props
    await invokeFunction(
      paymentsCharge,
      { orderId: "o1" },
      { props: { payments: { sandbox: false, currency: "USD" } } },
    ),
    // #endregion props
  ).toBe("USD:app:o1");
});

test("clients.hooks replaces the import's hook with invokeFunction", async () => {
  expect(
    // #region hooks
    await invokeFunction(
      paymentsCharge,
      { orderId: "o1" },
      { clients: { hooks: { payments: { getCustomer: fromTest } } } },
    ),
    // #endregion hooks
  ).toBe("SAR:test:o1");
});

test("an invalid prop fails with its coded error", async () => {
  const failure = await invokeFunction(
    paymentsCharge,
    { orderId: "o1" },
    { props: { payments: { sandbox: "yes" } } },
  ).catch((error: unknown) => error);
  expect(failure).toMatchObject({ code: "RELKIT_SERVICE_IMPORT_PROPS_INVALID" });
  expect(String((failure as Error).message)).toContain("sandbox");
});

test("createTestApplication takes props and hooks by the import's service name", async () => {
  application = await testApplication({
    // #region application
    props: { payments: { sandbox: true, currency: "EUR" } },
    hooks: { payments: { getCustomer: fromTest } },
    // #endregion application
  });
  expect(await application.runtime.invoke(paymentsCharge, { orderId: "o1" })).toBe("EUR:test:o1");
});

test("createTestApplication keeps the import's values when it is given none", async () => {
  application = await testApplication({});
  expect(await application.runtime.invoke(paymentsCharge, { orderId: "o1" })).toBe("SAR:app:o1");
});

/** A test application in an empty project with one route, which it needs to load. */
async function testApplication(
  options: Pick<NonNullable<Parameters<typeof createTestApplication>[1]>, "props" | "hooks">,
): Promise<TestApplication> {
  root = await mkdtemp(join(tmpdir(), "relkit-import-values-"));
  await mkdir(join(root, "src/routes"), { recursive: true });
  const route = new URL("../fixtures/application-cleanup-route.ts", import.meta.url).href;
  await writeFile(
    join(root, "src/routes/route.ts"),
    `export { cleanupRoute as ALL } from ${JSON.stringify(route)};`,
  );
  return createTestApplication({ env: defineEnv({}) }, { projectRoot: root, ...options });
}
