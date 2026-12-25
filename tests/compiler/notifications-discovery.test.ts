/**
 * The kind `notification` in the compiler (Labs): a notification is found by its call, named by its
 * service and word, drawn with its channels, bound by the manifest and typed in the registry, also in
 * a service named `notifications`; an application without one compiles to the output it had. RelKit's
 * own service, mounted in the folder `alerts`, compiles like an import marked as built in.
 */
import { beforeAll, expect, test } from "bun:test";
import { readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import ts from "relkit-typescript";
import { readFacts } from "../../packages/cli/src/compiler/discovery/source-facts.ts";
import { copyProject, registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { cli, typecheck } from "../integration/imported-service-fixture.ts";
import { compileProject, type FixtureCompilation } from "./fixture-runner.ts";

registerCommandCleanup();

const FIXTURE = resolve(import.meta.dir, "fixtures", "notifications");

let run: FixtureCompilation;
let graph: {
  readonly nodes: readonly Record<string, unknown>[];
  readonly edges: readonly Record<string, unknown>[];
};
beforeAll(async () => {
  run = await compileProject("notifications", FIXTURE);
  graph = JSON.parse(run.graphBytes);
});

test("a notification is a graph node with its channels, preference and input", () => {
  expect(run.diagnostics.filter((entry) => entry.severity === "error")).toEqual([]);
  const node = (id: string) =>
    graph.nodes.find((entry) => entry["kind"] === "notification" && entry["id"] === id);
  expect(node("orders.orderShipped")).toMatchObject({
    domainId: "orders",
    source: { file: "src/services/orders/notifications/order-shipped.notification.ts" },
    channels: ["inbox", "push"],
    preference: "required",
    urgency: "active",
    broadcast: false,
    sensitiveFields: ["carrier"],
    // In declared order, not by name.
    examples: [
      { name: "shipped", input: { orderId: "ord_1042", carrier: "DHL" } },
      { name: "collected", input: { orderId: "ord_1043", carrier: "none" } },
    ],
    input: { type: "object", required: ["carrier", "orderId"] },
  });
  expect(node("notifications.welcome")).toMatchObject({
    domainId: "notifications",
    channels: ["inbox"],
    broadcast: false,
  });
});

test("each descriptor that lists a notification has an edge to it", () => {
  const senders = graph.edges
    .filter((edge) => edge["kind"] === "uses-notification")
    .map(({ from, to }) => `${String(from)} -> ${String(to)}`);
  expect(senders.sort()).toEqual([
    "notifications.greet -> notifications.welcome",
    // An event function that lists the whole service.
    "orders.announceOrder -> orders.orderShipped",
    "orders.shipOrder -> orders.orderShipped",
  ]);
});

test("a notification in a file without the suffix gets the convention warning", async () => {
  const root = await copyProject("tests/compiler/fixtures/notifications");
  const folder = join(root, "src/services/notifications/notifications");
  await rename(join(folder, "welcome.notification.ts"), join(folder, "welcome.ts"));

  const { output } = await cli(root, "check");
  expect(output).toContain(
    "src/services/notifications/notifications/welcome.ts:4:24 - warning RELKIT_CONVENTION_SUFFIX",
  );
  expect(output).toContain('".notification.ts"');
}, 120_000);

test("the source names the call, its options and whether it writes an id", async () => {
  const file = "order-shipped.notification.ts";
  const path = join(FIXTURE, "src/services/orders/notifications", file);
  const text = await readFile(path, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true);
  const { factoryBindings } = readFacts(source);
  expect(factoryBindings).toMatchObject([
    { binding: "orderShipped", factory: "defineNotification", kind: "notification", id: "omitted" },
  ]);
});

test("a service keeps its notifications to itself, as it keeps its emails", async () => {
  const root = await copyProject("tests/compiler/fixtures/notifications");
  const greet = join(root, "src/services/notifications/functions/greet.function.ts");
  const source = await readFile(greet, "utf8");
  await writeFile(greet, source.replace('["notifications.welcome"]', '["orders.orderShipped"]'));

  const checked = await cli(root, "check");
  expect(checked.code).toBe(1);
  expect(checked.output).toContain("RELKIT_DEPENDENCY_PRIVATE");
  expect(checked.output).toContain(
    "notifications.greet lists orders.orderShipped, a notification of service orders",
  );
}, 120_000);

test("the built-in service takes the name of its folder, beside a service named notifications", async () => {
  const root = await copyProject("tests/compiler/fixtures/notifications");
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);

  const written = JSON.parse(
    await readFile(join(root, ".relkit/generated/application.graph.json"), "utf8"),
  ) as typeof graph;
  const node = (id: string) => written.nodes.find((entry) => entry["id"] === id);
  expect(node("alerts.listInbox")).toMatchObject({
    kind: "function",
    domainId: "alerts",
    import: { package: "relkit", packageName: "notifications.listInbox", builtIn: true },
  });
  expect(node("notifications.greet")?.["import"]).toBeUndefined();
  // It comes from no installed package, so the service lists none.
  expect(node("alerts")?.["imported"]).toBeUndefined();

  const { entities } = node("database")?.["capability"] as {
    readonly entities: readonly { readonly table: string; readonly imported?: object }[];
  };
  expect(entities.map(({ table }) => table)).toEqual([
    "orders",
    "alerts_items",
    "alerts_deliveries",
    "alerts_devices",
    "alerts_preferences",
    "alerts_memberships",
  ]);
  expect(entities.filter(({ imported }) => imported !== undefined)).toHaveLength(5);
  expect(entities[1]?.imported).toMatchObject({ service: "alerts", builtIn: true });
}, 120_000);

/** An option whose handler calls a function of the mounted service, and is typed by the answer. */
const MOUNT = `import { defineNotificationsService } from "relkit/notifications";
import { firstUser } from "./users.js";

export const alerts = defineNotificationsService({
  inbox: { live: false },
  locales: ["en", "ar"],
  userId: (session) => firstUser(session.user.id),
});
`;
const USERS = `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

const probe = defineFunction({
  input: s.object({}),
  output: s.object({ id: s.string() }),
  dependencies: { functions: ["alerts.listInbox"] },
  handler: async (_input, context) => {
    const { items } = await context.functions.alerts.listInbox({});
    return { id: items[0]?.id ?? "" };
  },
});
export const firstUser = (id: string) => (probe.kind === "function" ? id : "");
`;

/** What the application may do with the service, and what it may not. */
const USES = `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const uses = defineFunction({
  input: s.object({}),
  output: s.object({}),
  dependencies: { databases: ["database"], functions: ["alerts.listInbox"] },
  handler: async (_input, context) => {
    const { items } = await context.functions.alerts.listInbox({ filter: "unread" });
    const title: string | undefined = items[0]?.title;
    // @ts-expect-error The inbox has no such filter.
    await context.functions.alerts.listInbox({ filter: "unseen" });
    const [row] = await context.database.alertsItems.findMany({ limit: 1 });
    const read: Date | null | undefined = row?.readAt;
    // @ts-expect-error The application only reads the service's entities.
    await context.database.alertsPreferences.deleteMany({ where: {} });
    const written = { userId: "ada", notification: "orders.orderShipped", title: "Text", inbox: true };
    // @ts-expect-error Nor may it write a row of the inbox.
    await context.database.alertsItems.insert({ data: { ...written, createdAt: new Date() } });
    void [title, read];
    return {};
  },
});
`;

test("its members keep their types when its options reach a function that uses it", async () => {
  const root = await copyProject("tests/compiler/fixtures/notifications");
  await writeFile(join(root, "src/services/alerts/service.ts"), MOUNT);
  await writeFile(join(root, "src/services/alerts/users.ts"), USERS);
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  await writeFile(join(root, "uses.ts"), USES);
  const checked = await typecheck(root, "uses.ts");
  expect(checked.code, checked.output).toBe(0);
}, 120_000);

/** A function that lists a wrong name beside a right one. */
const PROBE = `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const probe = defineFunction({
  input: s.object({}),
  output: s.object({}),
  dependencies: {
    notifications: [
      "orders",
      "notifications.welcome",
      // @ts-expect-error No notification has this name.
      "orders.orderShiped",
    ],
  },
  handler: async () => ({}),
});
`;

test("the manifest binds each notification and the registry types its name", async () => {
  const root = await copyProject("tests/compiler/fixtures/notifications");
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);

  const generated = (file: string) => readFile(join(root, ".relkit/generated", file), "utf8");
  const manifest = await generated("runtime.manifest.ts");
  expect(manifest).toMatch(
    /bindDescriptorIdentity\(\w+\["orderShipped"\], "orders\.orderShipped"\)/u,
  );
  expect(manifest).toMatch(/bindDescriptorIdentity\(\w+\["welcome"\], "notifications\.welcome"\)/u);
  expect(await generated("context-registry.d.ts")).toContain(
    'readonly "orders.orderShipped": typeof import("../../src/services/orders/notifications/order-shipped.notification.js")["orderShipped"];',
  );

  await writeFile(join(root, "probe.ts"), PROBE);
  const checked = await typecheck(root, "probe.ts");
  expect(checked.code, checked.output).toBe(0);
}, 120_000);

test("an application without a notification generates nothing for them", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);

  const directory = join(root, ".relkit/generated");
  const files = (await readdir(directory, { withFileTypes: true })).filter((item) => item.isFile());
  expect(files.map((item) => item.name)).toContain("context-registry.d.ts");

  for (const { name } of files)
    expect(await readFile(join(directory, name), "utf8"), name).not.toMatch(/notification/iu);
}, 120_000);
