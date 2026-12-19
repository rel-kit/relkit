/**
 * The option type of `importService` (design D10, task 3.2) on TypeScript 5.9's language service and
 * TypeScript 7's language server: a kind with no entry shows the contract's message, one entry is
 * optional, several are required unless one is `default`, labels map one by one, a database on an
 * unsupported driver is left out, and a missing prop or hook is named. A hook without a default has
 * no `next` (task 3.9). `basePath`, `mount` and `middleware` are not options (task 4.2). `services`
 * names the folder of each sibling the export calls, typed from the folders that import it (task 6.2).
 * Only the message text is asserted: the two compilers differ in code and order.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { EDITORS, FIXTURE } from "./drivers.js";
import type { EditorDiagnostic, EditorDriver } from "./language-service.js";

const file = `${FIXTURE}/import-options.ts`;

/** A hand-written contract and export, as `relkit build` declares them, then one case. */
function source(body: string): string {
  return `import type { ImportOptions, ExportedService, ExportedServiceDescriptor, ExportHook, ListServiceDescriptor } from "relkit/services";
import type { Schema, ObjectInput, ObjectOutput, StringSchema } from "relkit/schema";

type Customer = Schema<ObjectInput<{ orderId: StringSchema }>, ObjectOutput<{ orderId: StringSchema }>>;
type Email = Schema<ObjectInput<{ email: StringSchema }>, ObjectOutput<{ email: StringSchema }>>;
type Props = Schema<ObjectInput<{ callbackUrl: StringSchema }>, ObjectOutput<{ callbackUrl: StringSchema }>>;
type Contract = {
  formatVersion: 1; package: { name: "@acme/moyasar"; version: "1.2.0" }; relkit: "1.4.1"; service: "moyasar";
  description: null; members: { function: [{ name: "moyasar.charge"; exposure: "public" }, { name: "moyasar.audit"; exposure: "private" }] };
  requirements: [{ kind: "cache"; labels: ["default"] }, { kind: "bucket"; labels: ["receipts", "exports"] }, { kind: "database"; labels: ["default"] }];
  drivers: ["postgres", "sqlite"]; env: [{ name: "MOYASAR_SECRET_KEY"; type: "secret-string"; sensitive: true; required: true }]; props: null; hooks: {}; entities: []; middleware: []; mounts: []; siblings: [];
  messages: { cache: "moyasar needs a cache provider. Add one to relkit.config.ts."; database: "moyasar needs a database with one of these drivers: postgres, sqlite." };
};
type Hooks = { readonly getCustomer: ExportHook<Customer, Email, false>; readonly describe: ExportHook<Customer, StringSchema, true> };
type Moyasar = ExportedService<Contract, ExportedServiceDescriptor<ListServiceDescriptor<string, readonly ["moyasar.charge"], readonly [], readonly [], readonly []>, Props, Hooks>>;
declare function mount<Connections, Drivers = {}>(): (options: ImportOptions<Moyasar, Connections, Drivers>) => void;
const props = { callbackUrl: "https://x" };
const hooks = { getCustomer: { handler: async ({ orderId }: { orderId: string }) => ({ email: orderId }) } };
type One = { cache: "requests"; bucket: "files"; database: "main" };
declare const secret: import("relkit/config").BindingValueRef;
type Three = { cache: "requests" | "timeline" | "sessions"; bucket: "files" | "archive"; database: "main" };
type Sibling = ExportedService<Omit<Contract, "service" | "siblings"> & { service: "plans"; siblings: ["moyasar"] }, ExportedServiceDescriptor<ListServiceDescriptor<string, readonly ["moyasar.charge"], readonly [], readonly [], readonly []>, Props, Hooks>>;
declare function subscribe<Folders>(): (options: ImportOptions<Sibling, One, {}, Folders>) => void;
type Pay = { readonly package: "@acme/moyasar"; readonly export: "moyasar" };
${body}
`;
}

const CASES: readonly {
  readonly name: string;
  readonly body: string;
  readonly messages: readonly string[];
}[] = [
  {
    name: "no cache: the key shows the contract's message",
    body: `mount<{ bucket: "files"; database: "main" }>()({ props, hooks });`,
    messages: ["moyasar needs a cache provider. Add one to relkit.config.ts."],
  },
  {
    name: "no cache: a named entry is not assignable to the message",
    body: `mount<{ bucket: "files"; database: "main" }>()({ props, hooks, cache: "requests" });`,
    messages: [`'"requests"' is not assignable to type '"moyasar needs a cache provider.`],
  },
  { name: "one entry per kind is optional", body: `mount<One>()({ props, hooks });`, messages: [] },
  {
    name: "three caches: the key is required and lists them",
    body: `mount<Three>()({ props, hooks, bucket: "files" });`,
    messages: ["'cache' is missing", '"requests"'],
  },
  {
    name: "three caches: an unknown name is refused",
    body: `mount<Three>()({ props, hooks, bucket: "files", cache: "other" });`,
    messages: [`'"other"' is not assignable`],
  },
  {
    name: "several entries with default are optional",
    body: `mount<{ cache: "default" | "timeline"; bucket: "files"; database: "main" }>()({ props, hooks });`,
    messages: [],
  },
  {
    name: "two labelled buckets map one by one",
    body: `mount<Three>()({ props, hooks, cache: "requests", bucket: { receipts: "files", exports: "archive" } });`,
    messages: [],
  },
  {
    name: "a database on an unsupported driver shows the drivers",
    body: `mount<One, { main: "mongo" }>()({ props, hooks });`,
    messages: ["moyasar needs a database with one of these drivers: postgres, sqlite."],
  },
  {
    name: "a missing required prop",
    body: `mount<One>()({ hooks, props: {} });`,
    messages: ["callbackUrl"],
  },
  {
    name: "a missing required hook",
    body: `mount<One>()({ props, hooks: {} });`,
    messages: ["getCustomer"],
  },
  {
    name: "a hook without a default has no next",
    body: `mount<One>()({ props, hooks: { getCustomer: { handler: async (input: { orderId: string }, _relkit: unknown, next: unknown) => ({ email: input.orderId }) } } });`,
    messages: ["not assignable"],
  },
  {
    name: "access names the fixture registry's roles for the export's functions",
    body: `mount<One>()({ props, hooks, access: { charge: { roles: ["owner"], permissions: ["member:create"] } } });`,
    messages: [],
  },
  {
    name: "access refuses an unknown role",
    body: `mount<One>()({ props, hooks, access: { charge: { roles: ["admin"] } } });`,
    messages: ['"admin"'],
  },
  {
    name: "access refuses a private function",
    body: `mount<One>()({ props, hooks, access: { audit: { roles: ["owner"] } } });`,
    messages: ["audit"],
  },
  {
    name: "env renames the contract's variables with a builder",
    body: `mount<One>()({ props, hooks, env: { MOYASAR_SECRET_KEY: secret } });`,
    messages: [],
  },
  {
    name: "env refuses a variable the contract does not list",
    body: `mount<One>()({ props, hooks, env: { OTHER_KEY: secret } });`,
    messages: ["OTHER_KEY"],
  },
  {
    name: "a hook with a default receives next",
    body: `mount<One>()({ props, hooks: { ...hooks, describe: { handler: async (input, _relkit, next) => \`\${await next(input)} (paid)\` } } });`,
    messages: [],
  },
  // A sibling export is reached through the folder that imports it (design D18, task 6.2).
  {
    name: "a sibling no folder imports shows what to import",
    body: `subscribe<{ shop: { package: "@acme/shop"; export: "shop" } }>()({ props, hooks });`,
    messages: [
      "plans calls its sibling moyasar. Import moyasar from @acme/moyasar in a service folder of its own.",
    ],
  },
  {
    name: "one folder importing the sibling is optional",
    body: `subscribe<{ payments: Pay }>()({ props, hooks });`,
    messages: [],
  },
  {
    name: "two folders importing the sibling: services is required",
    body: `subscribe<{ payments: Pay; "payments-eu": Pay }>()({ props, hooks });`,
    messages: ["'services' is missing"],
  },
  {
    name: "two folders importing the sibling: services names one",
    body: `subscribe<{ payments: Pay; "payments-eu": Pay }>()({ props, hooks, services: { moyasar: "payments-eu" } });`,
    messages: [],
  },
  {
    name: "services refuses a folder that does not import the sibling",
    body: `subscribe<{ payments: Pay; "payments-eu": Pay; shop: { package: "@acme/shop"; export: "shop" } }>()({ props, hooks, services: { moyasar: "shop" } });`,
    messages: [`'"shop"' is not assignable`],
  },
  {
    name: "a folder named default is not chosen for a sibling",
    body: `subscribe<{ default: Pay; payments: Pay }>()({ props, hooks });`,
    messages: ["'services' is missing"],
  },
  {
    name: "an export whose contract does not name its siblings takes services as an option",
    body: `declare function wide<Folders>(): (options: ImportOptions<ExportedService<Omit<Contract, "siblings"> & { siblings: readonly string[] }, ExportedServiceDescriptor<ListServiceDescriptor<string, readonly ["moyasar.charge"], readonly [], readonly [], readonly []>, Props, Hooks>>, One, {}, Folders>) => void;
wide<{ payments: Pay; "payments-eu": Pay }>()({ props, hooks });
wide<{}>()({ props, hooks, services: { moyasar: "payments-eu" } });`,
    messages: [],
  },
  {
    name: "services is not an option of an export without siblings",
    body: `mount<One>()({ props, hooks, services: { moyasar: "payments" } });`,
    messages: ["'services' does not exist"],
  },
  // Routing is not an import option: files in src/routes mount routes and middleware (design D16).
  ...['basePath: "/pay"', "mount: false", 'middleware: ["moyasar.audit"]'].map((option) => ({
    name: `routing is not an import option: ${option.slice(0, option.indexOf(":"))}`,
    body: `mount<One>()({ props, hooks, ${option} });`,
    messages: [`'${option.slice(0, option.indexOf(":"))}' does not exist`],
  })),
];

for (const [name, start] of Object.entries(EDITORS))
  describe(name, () => {
    let driver: EditorDriver;
    beforeAll(async () => {
      driver = await start();
    }, 120_000);
    afterAll(async () => {
      await (driver as EditorDriver | undefined)?.close();
    });

    for (const testCase of CASES)
      test(
        testCase.name,
        async () => {
          const found = await driver.diagnostics(file, source(testCase.body));
          const text = found.map((diagnostic: EditorDiagnostic) => diagnostic.message).join("\n");
          if (testCase.messages.length === 0) expect(text).toBe("");
          else for (const message of testCase.messages) expect(text).toContain(message);
        },
        60_000,
      );
  });
