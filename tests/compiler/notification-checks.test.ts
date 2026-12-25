/**
 * The rules `relkit check` has for notifications (Labs, design D2, D3, D5 and D9): each code from one
 * change to an application that passes, with the message and the next step a developer reads.
 */
import { expect, test } from "bun:test";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { copyProject, registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { cli } from "../integration/imported-service-fixture.ts";

registerCommandCleanup();

const NOTIFICATION = "src/services/orders/notifications/offer.notification.ts";
const ALERTS = "src/services/alerts/service.ts";
const mounts = (
  name: string,
  options = "{ inbox: { live: false } }",
) => `import { defineNotificationsService } from "relkit/notifications";

export const ${name} = defineNotificationsService(${options});
`;
const notification = (
  options: string,
) => `import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

export const offer = defineNotification({
  input: s.object({}),
  content: () => ({ title: "An offer" }),
  ${options}
});
`;

/** Checks a copy of the fixture after a change to it, given as files; null removes one. */
async function check(files: Readonly<Record<string, string | null>>) {
  const root = await copyProject("tests/compiler/fixtures/notifications");
  for (const [path, text] of Object.entries(files)) {
    const file = join(root, path);
    if (text === null) {
      await rm(file, { recursive: true });
      continue;
    }
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, text);
  }
  const { code, output } = await cli(root, "check");
  return { code, output: output.replace(/\s+/gu, " ") };
}

/** The parts of the application that use the mounted service, which go when it does. */
const USES_ALERTS = { "src/services/reports": null, "src/routes": null };

test("an application with one service, a database and sign-in passes", async () => {
  const { code, output } = await check({
    [NOTIFICATION]: notification('channels: { push: { unless: "seen" } }, preference: "optIn",'),
  });
  expect(output).not.toContain("RELKIT_NOTIFICATION_");
  expect(code, output).toBe(0);
}, 60_000);

test("a notification without the service", async () => {
  const { code, output } = await check({ "src/services/alerts": null, ...USES_ALERTS });
  expect(code).toBe(1);
  expect(output).toContain(
    "RELKIT_NOTIFICATION_SERVICE_MISSING: The application defines notifications.welcome and has no notifications service",
  );
  expect(output).toMatch(/let `relkit add notification` write it.*relkit db migrate create/u);
  // One error, however many notifications there are.
  expect(output.split("error RELKIT_NOTIFICATION_SERVICE_MISSING")).toHaveLength(2);
}, 60_000);

test("an application with neither a notification nor the service has nothing to report", async () => {
  const { output } = await check({
    "src/services/alerts": null,
    ...USES_ALERTS,
    "src/services/orders": null,
    "src/services/notifications": null,
  });
  expect(output).not.toContain("RELKIT_NOTIFICATION_");
}, 60_000);

test("a second service", async () => {
  const { code, output } = await check({ "src/services/pings/service.ts": mounts("pings") });
  expect(code).toBe(1);
  expect(output).toContain(
    "src/services/pings/service.ts:3:22 - error RELKIT_NOTIFICATION_SERVICE_DUPLICATE: src/services/pings and src/services/alerts both mount the notifications service",
  );
}, 60_000);

test("the service without an auth service", async () => {
  const { code, output } = await check({ "src/services/auth": null });
  expect(code).toBe(1);
  expect(output).toContain(
    "src/services/alerts/service.ts:7:23 - error RELKIT_NOTIFICATION_AUTH: The notifications service alerts takes the user from the session, and the application has no auth service",
  );
}, 60_000);

test.each([
  ['channels: { push: false }, preference: "optIn",', "has push off"],
  [
    'channels: { push: true }, preference: "optIn", urgency: "timeSensitive",',
    'has urgency: "timeSensitive"',
  ],
])(
  "a preference that contradicts itself: %s",
  async (options, why) => {
    const { code, output } = await check({ [NOTIFICATION]: notification(options) });
    expect(code).toBe(1);
    expect(output).toContain("offer.notification.ts:4:22 - error RELKIT_NOTIFICATION_PREFERENCE");
    expect(output).toContain(why);
  },
  60_000,
);

test.each([
  ["channels: { inbox: false },", "has no channel on"],
  ['channels: { inbox: false, push: { unless: "read" } },', "unless reads the inbox"],
])(
  "channels that cannot deliver: %s",
  async (options, why) => {
    const { code, output } = await check({ [NOTIFICATION]: notification(options) });
    expect(code).toBe(1);
    expect(output).toContain("offer.notification.ts:4:22 - error RELKIT_NOTIFICATION_CHANNELS");
    expect(output).toContain(why);
  },
  60_000,
);

test("a database the service does not run on", async () => {
  const root = "tests/compiler/fixtures/notifications/relkit.config.ts";
  const config = (await readFile(root, "utf8"))
    .replace('import { sqlite } from "relkit/database"', 'import { mongo } from "@relkit/mongodb"')
    .replace("sqlite()", "mongo()");
  const { code, output } = await check({ "relkit.config.ts": config });
  expect(code).toBe(1);
  expect(output).toContain(`${ALERTS}:7:23 - error RELKIT_NOTIFICATION_DATABASE`);
  for (const driver of ["postgres", "mysql", "sqlite"]) expect(output).toContain(driver);
}, 60_000);

test("no database service at all", async () => {
  const { code, output } = await check({ "src/services/database": null, ...USES_ALERTS });
  expect(code).toBe(1);
  expect(output).toContain(`${ALERTS}:7:23 - error RELKIT_NOTIFICATION_DATABASE`);
}, 60_000);

test("the live inbox without a cache names both ways out", async () => {
  const { code, output } = await check({ [ALERTS]: mounts("alerts", "") });
  expect(code).toBe(1);
  expect(output).toContain(
    'RELKIT_APP_STORE_REQUIRED: channel "alerts.inbox" needs cache. Add cache: { default: redis() } to defineApp, or turn the live inbox off with defineNotificationsService({ inbox: { live: false } }).',
  );
  expect(output.split(" - error ")).toHaveLength(2);
}, 60_000);

test.each([
  [
    "a function",
    {
      "src/services/orders/functions/ship-order.function.ts": `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const shipOrder = defineFunction({
  input: s.object({}),
  output: s.object({}),
  dependencies: { functions: ["alerts.accept"] },
  handler: async () => ({}),
});
`,
    },
  ],
  [
    "a route",
    {
      "src/routes/accept/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: "alerts.accept" });
`,
    },
  ],
  [
    "a tool",
    {
      "src/services/orders/tools/accept.tool.ts": `import { defineTool } from "relkit/tools";

export const accept = defineTool({
  description: "Sends",
  target: "alerts.accept",
  sideEffect: "write",
  approval: "never",
});
`,
    },
  ],
])(
  "the service's private function cannot be reached from %s",
  async (_, files) => {
    const { code, output } = await check(files);
    expect(code, output).toBe(1);
    expect(output).toContain("error RELKIT_DEPENDENCY_PRIVATE");
    expect(output).toContain("alerts.accept");
  },
  60_000,
);

const route = (names: string) => `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ ${names} });
`;

test.each([
  ["a route", { "src/routes/groups/route.ts": route('POST: "alerts.addToGroup"') }, "addToGroup"],
  [
    "a route with options",
    {
      "src/routes/groups/route.ts": route(
        'DELETE: { target: "alerts.removeFromGroup", success: { status: 204 } }',
      ),
    },
    "removeFromGroup",
  ],
  [
    "a raw route",
    {
      "src/routes/groups/route.ts": `import { defineRoute } from "relkit/routes";

export const POST = defineRoute({
  dependencies: { functions: ["alerts.removeUser"] },
  handler: async () => new Response(null),
});
`,
    },
    "removeUser",
  ],
  [
    "a tool",
    {
      "src/services/orders/tools/groups.tool.ts": `import { defineTool } from "relkit/tools";

export const groups = defineTool({
  description: "Adds a user",
  target: "alerts.addToGroup",
  sideEffect: "write",
  approval: "never",
});
`,
    },
    "addToGroup",
  ],
  [
    "another service",
    {
      "src/services/orders/service.ts": `import { defineService } from "relkit/services";

export const orders = defineService({ functions: ["orders.shipOrder", "alerts.removeUser"] });
`,
    },
    "removeUser",
  ],
])(
  "a function that is for handlers cannot be named by %s",
  async (_, files, word) => {
    const { code, output } = await check(files);
    expect(code, output).toBe(1);
    expect(output).toContain("error RELKIT_NOTIFICATION_SERVER_ONLY");
    expect(output).toContain(`names alerts.${word}, which takes the user from its input`);
    expect(output).toContain(`Call alerts.${word} from a function of the application`);
  },
  60_000,
);

test("a function of the application may call each of them, and a route may name it", async () => {
  const { code, output } = await check({
    "src/services/orders/functions/leave.function.ts": `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const leave = defineFunction({
  input: s.object({}),
  output: s.object({}),
  dependencies: {
    functions: ["alerts.addToGroup", "alerts.removeFromGroup", "alerts.removeUser"],
  },
  handler: async (_input, context) => {
    await context.functions.alerts.addToGroup({ group: "depot", users: "ada" });
    await context.functions.alerts.removeFromGroup({ group: "depot", users: ["ada"] });
    await context.functions.alerts.removeUser({ userId: "ada" });
    return {};
  },
});
`,
    "src/routes/leave/route.ts": route('POST: "orders.leave"'),
  });
  expect(output).not.toContain("RELKIT_NOTIFICATION_");
  expect(code, output).toBe(0);
}, 60_000);

const EXPORT = (service: string) => `import { exportService } from "relkit/services";
import { ${service} } from "./service.js";

export default exportService(${service}, { description: "A service of a package." });
`;

test("a package whose exported service defines and sends a notification", async () => {
  const { code, output } = await check({
    "src/services/alerts": null,
    ...USES_ALERTS,
    "src/services/notifications": null,
    "src/services/orders/export.ts": EXPORT("orders"),
  });
  expect(code).toBe(1);
  const refused = "error RELKIT_SERVICE_EXPORT_NOTIFICATION: The exported service orders";
  expect(output).toContain(
    `src/services/orders/notifications/order-shipped.notification.ts:4:29 - ${refused} defines the notification orders.orderShipped`,
  );
  expect(output).toContain(`${refused} sends orders.orderShipped from orders.shipOrder`);
  expect(output).toContain("Publish an event the application can send from, or declare a hook");
  // The package is not asked for a service to deliver what it may not have.
  expect(output).not.toContain("RELKIT_NOTIFICATION_SERVICE_MISSING");
}, 60_000);

test("a package that exports its notifications service", async () => {
  const { code, output } = await check({
    "src/services/auth": null,
    "src/services/alerts/export.ts": EXPORT("alerts"),
  });
  expect(code).toBe(1);
  expect(output).toContain(
    `${ALERTS}:7:23 - error RELKIT_SERVICE_EXPORT_NOTIFICATION: The exported service alerts is a notifications service`,
  );
  expect(output).not.toContain("RELKIT_NOTIFICATION_AUTH");
}, 60_000);
