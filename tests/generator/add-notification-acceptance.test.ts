/** Verifies `relkit add notification` through the public plan and apply API. */
import { expect } from "bun:test";
import { mkdir, readdir, readFile, rename, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { checkProject } from "../../packages/cli/src/commands/check.ts";
import {
  ADD_FAILURE_CODES,
  normalizeAddRequest,
  planAdd,
} from "../../packages/cli/src/scaffolding/index.ts";
import {
  add,
  linkDependencies,
  project,
  registerAddCleanup,
  addTest as test,
  withoutStarterExports,
} from "./add-acceptance-fixture.js";

registerAddCleanup();

const packages = resolve(import.meta.dir, "../../integrations/packages");
const NOTIFICATION = "src/services/hello/notifications/order-shipped.notification.ts";
const SHIPPED = ["notification", "Order Shipped", "--service", "hello"] as const;
const IDENTITY = "src/routes/notifications/push/identity/route.ts";
const FIRST_FILES = [
  "src/routes/notifications/archive/route.ts",
  "src/routes/notifications/devices/[installationId]/route.ts",
  "src/routes/notifications/devices/route.ts",
  "src/routes/notifications/preferences/route.ts",
  "src/routes/notifications/read/route.ts",
  "src/routes/notifications/route.ts",
  "src/routes/notifications/seen/route.ts",
  "src/routes/notifications/summary/route.ts",
  NOTIFICATION,
  "src/services/notifications/service.ts",
];

/** What a run says when it adds a cache entry nobody asked for. */
const LIVE_INBOX = expect.stringMatching(/cache\.default.*REDIS_URL.*inbox: \{ live: false \}/);

const read = (root: string, path: string) => readFile(join(root, path), "utf8");
const plan = (root: string, args: readonly string[]) =>
  planAdd(normalizeAddRequest([...args, "--project-root", root]));

/** An application with sign-in, which the notifications service takes the user from. */
async function signedIn(template = "api"): Promise<string> {
  const root = await project(template);
  await add(root, ["auth", "--database-dialect", "sqlite", "--no-install"]);
  return root;
}

/** Gives the application a service of its own in the default folder. */
async function ownNotifications(root: string): Promise<void> {
  const folder = join(root, "src/services/notifications");
  await mkdir(join(folder, "constants"), { recursive: true });
  await writeFile(
    join(folder, "service.ts"),
    `import { defineService } from "relkit/services";\n\nexport const notifications = defineService({});\n`,
  );
  await writeFile(
    join(folder, "constants/limits.constants.ts"),
    `import { defineConstants } from "relkit";\n\nexport const limits = defineConstants({ perDay: 5 });\n`,
  );
}

/** The route files of the documentation without the identity one, as an application has them. */
async function documentedRoutes(): Promise<string[]> {
  const folder = resolve(import.meta.dir, "../../apps/docs/examples/notifications/routes");
  const names = (await readdir(folder)).filter((name) => name !== "push-identity.route.ts");
  const sources = await Promise.all(names.map((name) => read(folder, name)));
  return sources.map((source) => source.replace(/^\/\/ #.*\n/gm, "").replace(/^\/\*\*.*\n/, ""));
}

/** The check's findings, with the push adapters linked as an install would. */
async function findings(root: string) {
  await linkDependencies(root);
  for (const name of ["fcm", "onesignal"])
    await symlink(join(packages, name), join(root, "node_modules/@relkit", name)).catch(
      () => undefined,
    );
  const { diagnostics } = await checkProject({ projectRoot: root });
  return withoutStarterExports(root, diagnostics).filter(({ severity }) => severity !== "info");
}

test("the first notification writes the service, its routes and the descriptor", async () => {
  const root = await signedIn();
  const preview = await plan(root, SHIPPED);
  expect(preview.artifacts).toContainEqual({
    kind: "notification",
    path: NOTIFICATION,
    id: "hello.orderShipped",
    binding: "orderShipped",
  });
  await expect(read(root, NOTIFICATION)).rejects.toThrow("ENOENT");
  const result = await add(root, SHIPPED);
  expect(result.createdFiles).toEqual(FIRST_FILES);
  expect(result.nextSteps.join("\n")).toContain("relkit db migrate create");
  expect(await read(root, "src/services/notifications/service.ts")).toBe(
    `import { defineNotificationsService } from "relkit/notifications";\n\nexport const notifications = defineNotificationsService();\n`,
  );
  const descriptor = await read(root, NOTIFICATION);
  expect(descriptor).toContain("export const orderShipped = defineNotification({");
  expect(descriptor).not.toContain("channels");
  expect(await read(root, "src/routes/notifications/route.ts")).toContain(
    'GET: { target: "notifications.listInbox", client: { operation: "query" } },',
  );
  expect(await read(root, "src/routes/notifications/read/route.ts")).toContain(
    'POST: "notifications.markRead",',
  );
  // The live inbox needs a cache entry, and the service is written without options.
  expect(await read(root, "relkit.config.ts")).toContain("cache: { default: redis() }");
  expect(result.notes).toEqual([LIVE_INBOX]);
  const routes = await Promise.all(
    FIRST_FILES.filter((path) => path.startsWith("src/routes")).map((path) => read(root, path)),
  );
  // The documentation shows these routes, and its browser example compiles the hooks against them.
  expect(routes.toSorted()).toEqual((await documentedRoutes()).toSorted());
  expect(routes.join("\n")).not.toMatch(/addToGroup|removeFromGroup|removeUser|getPushIdentity/);
  expect(await findings(root)).toEqual([]);

  const second = await plan(root, ["notification", "Order Delayed", "--service", "hello"]);
  expect(second.operations.map(({ path }) => path)).toEqual([
    "src/services/hello/notifications/order-delayed.notification.ts",
  ]);
  expect([second.nextSteps, second.notes]).toEqual([[], undefined]);

  // Its stored items name it, so moving the file by hand warns as it does for a task.
  await rename(join(root, NOTIFICATION), join(root, NOTIFICATION.replace("shipped", "sent")));
  expect((await findings(root)).map(({ code }) => code)).toContain("RELKIT_IDENTITY_MOVED");
}, 60_000);

test("--provider adds the entry, turns push on and, for OneSignal, writes the identity route", async () => {
  for (const [provider, factory, variable] of [
    ["fcm", "fcm", "FCM_PRIVATE_KEY"],
    ["onesignal", "onesignal", "ONESIGNAL_IDENTITY_KEY"],
  ] as const) {
    const root = await signedIn();
    const result = await add(root, [...SHIPPED, "--provider", provider]);
    expect(result.installedPackages).toContain(`@relkit/${provider}`);
    expect(result.notes).toEqual([
      LIVE_INBOX,
      expect.stringContaining("the new entry providers.push.default"),
      // The entry is written without appUrl, and a push whose url is a path then has no link.
      expect.stringContaining(`${factory}({ appUrl: "https://`),
    ]);
    const config = await read(root, "relkit.config.ts");
    expect(config).toContain(`import { ${factory} } from "@relkit/${provider}";`);
    expect(config).toContain(`providers: { push: { default: ${factory}() } }`);
    expect(await read(root, ".env.example")).toContain(`${variable}=`);
    expect(await read(root, NOTIFICATION)).toContain("channels: { push: true },");
    expect(result.createdFiles.includes(IDENTITY)).toBe(provider === "onesignal");
    expect(await findings(root), provider).toEqual([]);
  }
}, 120_000);

test("a later --provider adds the entry and the identity route that is missing", async () => {
  const root = await signedIn();
  await add(root, SHIPPED);
  const args = ["notification", "Order Delayed", "--service", "hello", "--provider"];
  const later = await plan(root, [...args, "onesignal"]);
  expect(later.operations.filter(({ action }) => action === "create").map((o) => o.path)).toEqual([
    IDENTITY,
    "src/services/hello/notifications/order-delayed.notification.ts",
  ]);
  await add(root, [...args, "onesignal"]);
  const third = await plan(root, [
    ...["notification", "Order Lost", "--service", "hello", "--provider", "fcm"],
  ]);
  expect(third.operations.map(({ path }) => path)).toEqual([
    "src/services/hello/notifications/order-lost.notification.ts",
  ]);
  expect(third.notes).toEqual([
    "Pushes use the existing push entry default (onesignal); the configuration is unchanged.",
  ]);
});

test("a taken folder stops with nothing planned, and --service-folder chooses another", async () => {
  const root = await signedIn();
  await ownNotifications(root);
  await expect(plan(root, SHIPPED)).rejects.toMatchObject({
    code: ADD_FAILURE_CODES.collision,
    message: expect.stringContaining("--service-folder"),
  });
  await add(root, [...SHIPPED, "--service-folder", "User Alerts"]);
  expect(await read(root, "src/services/user-alerts/service.ts")).toContain(
    "export const userAlerts = defineNotificationsService();",
  );
  expect(await read(root, "src/routes/user-alerts/seen/route.ts")).toContain(
    'POST: "userAlerts.markSeen",',
  );
  expect(await findings(root)).toEqual([]);
  await expect(
    plan(root, ["notification", "Late", "--service", "hello", "--service-folder", "alerts"]),
  ).rejects.toMatchObject({
    code: ADD_FAILURE_CODES.usage,
    message: expect.stringContaining("src/services/user-alerts"),
  });
}, 60_000);

test("a second notification needs no --service in an application with one service", async () => {
  const root = await signedIn("minimal");
  await add(root, ["notification", "Order Shipped"]);
  const second = await plan(root, ["notification", "Order Delayed"]);
  expect(second.operations.map(({ path }) => path)).toEqual([
    "src/services/hello/notifications/order-delayed.notification.ts",
  ]);
  await expect(
    plan(root, ["notification", "Late", "--service", "notifications"]),
  ).rejects.toMatchObject({ code: ADD_FAILURE_CODES.usage });
});

test("an application without sign-in, an unknown adapter and a foreign flag write nothing", async () => {
  const root = await project("api");
  await expect(plan(root, SHIPPED)).rejects.toMatchObject({
    code: ADD_FAILURE_CODES.usage,
    message: expect.stringContaining("relkit add auth"),
  });
  const args = ["notification", "Late", "--provider", "novu", "--project-root", root];
  expect(() => normalizeAddRequest(args)).toThrow(
    /RelKit ships no push adapter named novu\. Use --provider with one of: fcm, onesignal/,
  );
  expect(() => normalizeAddRequest(["notification", "Late", "--template", "x"])).toThrow(
    expect.objectContaining({ code: ADD_FAILURE_CODES.usage }),
  );
  expect(() => normalizeAddRequest(["function", "Late", "--service-folder", "x"])).toThrow(
    expect.objectContaining({ code: ADD_FAILURE_CODES.usage }),
  );
});
