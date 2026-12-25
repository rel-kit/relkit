/**
 * The notifications pages' example as one application, with the push adapter they write: `relkit
 * check` passes on it, and the adapter answers for a provider that a local server plays.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { runInNewContext } from "node:vm";
import { format } from "prettier";
import type { PushContext, PushMessage, PushTarget } from "relkit/notifications/provider";
import type { AcmeAudience } from "../examples/notifications/relkit-acme-push/src/index.js";
import { createAcmePush } from "../examples/notifications/relkit-acme-push/src/runtime.js";

const docs = join(import.meta.dir, "..");
const example = join(docs, "examples/notifications");
const browser = join(docs, "examples/notifications-browser");
const AUTH_ENTITIES = "src/services/database/entities/auth.entities.ts";
const PACKAGE = "relkit-acme-push";

/** Where each file of the example goes, as its page says. */
const PLACES: Readonly<Record<string, string>> = {
  "push.config.ts": "relkit.config.ts",
  "languages.service.ts": "src/services/notifications/service.ts",
  "routes/inbox.route.ts": "src/routes/notifications/route.ts",
  "routes/preferences.route.ts": "src/routes/notifications/preferences/route.ts",
  "routes/read.route.ts": "src/routes/notifications/read/route.ts",
  "routes/summary.route.ts": "src/routes/notifications/summary/route.ts",
  "routes/seen.route.ts": "src/routes/notifications/seen/route.ts",
  "routes/archive.route.ts": "src/routes/notifications/archive/route.ts",
  "routes/devices.route.ts": "src/routes/notifications/devices/route.ts",
  "routes/device.route.ts": "src/routes/notifications/devices/[installationId]/route.ts",
  "routes/push-identity.route.ts": "src/routes/notifications/push/identity/route.ts",
};
/** The test of the example, whose imports name the files where the application has them. */
const APP_TEST = "arrival.test.ts";
const FOLDERS = { event: "events", function: "functions", notification: "notifications" } as const;

/** What the pages take from other setups: a table and a service of the application's own, and sign-in. */
const SETUP: Readonly<Record<string, string>> = {
  "package.json": JSON.stringify({
    name: "notifications-example",
    type: "module",
    dependencies: { relkit: "workspace:*", [PACKAGE]: "1.0.0" },
  }),
  "tsconfig.json": JSON.stringify({
    extends: "../../../../tsconfig.base.json",
    compilerOptions: {
      composite: false,
      declaration: false,
      declarationMap: false,
      noEmit: true,
    },
    include: ["**/*.ts"],
  }),
  "src/services/database/service.ts": `import { defineDatabase } from "relkit/database";
import { authEntities } from "./entities/auth.entities.js";
import { Order } from "./entities/order.entity.js";
export const database = defineDatabase({ entities: { ...authEntities, orders: Order } });
`,
  "src/services/database/entities/order.entity.ts": `import { defineEntity } from "relkit/database";
export const Order = defineEntity("Order", (t) => ({ id: t.id() }));
`,
  "src/services/orders/service.ts": `import { defineService } from "relkit/services";
export const orders = defineService({ functions: ["orders.shipOrder"] });
`,
  "src/services/auth/service.ts": `import { defineBetterAuthService } from "@relkit/better-auth";
const auth_ = {
  options: {},
  handler: async () => new Response(null, { status: 404 }),
  api: {},
  $Infer: {} as { readonly Session: { session: { id: string }; user: { id: string; email: string } } },
};
export const auth = defineBetterAuthService({ auth: auth_ });
`,
};

let root: string;
beforeAll(async () => {
  await mkdir(join(docs, ".relkit"), { recursive: true });
  root = await mkdtemp(join(docs, ".relkit/notifications-example-"));
  const write = async (path: string, text: string) => {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  };
  for (const [path, text] of Object.entries(SETUP)) await write(path, text);
  const authEntities = Bun.file(join(docs, "../../examples/auth", AUTH_ENTITIES));
  await write(AUTH_ENTITIES, await authEntities.text());
  for (const file of await readdir(example, { recursive: true })) {
    const kind = /^[^/]+\.(event|function|notification)\.ts$/u.exec(file)?.[1];
    const place =
      kind === undefined
        ? PLACES[file]
        : `src/services/orders/${FOLDERS[kind as keyof typeof FOLDERS]}/${file}`;
    if (place === undefined) continue;
    const source = await Bun.file(join(example, file)).text();
    await write(place, source.replace(`./${PACKAGE}/src/index.js`, PACKAGE));
  }
  const appTest = await Bun.file(join(example, APP_TEST)).text();
  await write(
    `tests/${APP_TEST}`,
    appTest
      .replace("./push.config.js", "../relkit.config.js")
      .replace(/"\.\/([\w-]+\.function\.js)"/gu, '"../src/services/orders/functions/$1"'),
  );

  const installed = `node_modules/${PACKAGE}`;
  await cp(join(example, PACKAGE), join(root, installed), { recursive: true });
  const javascript = new Bun.Transpiler({ loader: "ts" });
  for (const file of ["index", "runtime"]) {
    const source = await Bun.file(join(example, PACKAGE, `src/${file}.ts`)).text();
    await write(`${installed}/dist/${file}.js`, javascript.transformSync(source));
    await write(`${installed}/dist/${file}.d.ts`, `export * from "../src/${file}.js";\n`);
  }
});
afterAll(() => rm(root, { recursive: true, force: true }));

const formatted = (source: string): Promise<string> =>
  format(source, { parser: "typescript", printWidth: 100 });

/** Runs `relkit check` on the application. */
const check = () =>
  bun(join(docs, "../../packages/cli/dist/bin.js"), "check", "--project-root", root);

/** Runs Bun in the application. */
async function bun(...args: readonly string[]) {
  const ran = Bun.spawn(["bun", ...args], { cwd: root, stdout: "pipe", stderr: "pipe" });
  const output = (await new Response(ran.stdout).text()) + (await new Response(ran.stderr).text());
  return { code: await ran.exited, output };
}

test("the example passes relkit check and its own test, and a route to addToGroup does not", async () => {
  const passed = await check();
  expect(passed.output).toContain("RELKIT_PUSH_LOCAL_OUTBOX");
  expect(passed).toMatchObject({ code: 0 });
  // The browser's files are compiled against what the application generates.
  const generated = await Bun.file(join(root, ".relkit/generated/client-registry.d.ts")).text();
  expect(await formatted(generated)).toBe(
    await Bun.file(join(browser, "client-registry.d.ts")).text(),
  );

  const tested = await bun("test", `tests/${APP_TEST}`);
  expect(tested.output).toContain("4 pass");
  expect(tested.code).toBe(0);

  const route = join(root, "src/routes/groups/route.ts");
  await mkdir(dirname(route), { recursive: true });
  await writeFile(
    route,
    `import { defineRoutes } from "relkit/routes";
export const routes = defineRoutes({ POST: "notifications.addToGroup" });
`,
  );
  const refused = await check();
  expect(refused.output).toContain("RELKIT_NOTIFICATION_SERVER_ONLY");
  expect(refused.code).not.toBe(0);
}, 120_000);

const message: PushMessage = {
  id: "dlv_1",
  title: "Your order is almost there",
  data: {},
  notification: "orders.orderArriving",
  urgency: "active",
  ttlSeconds: 60,
};
const context: PushContext = {
  signal: new AbortController().signal,
  entry: "default",
  idempotencyKey: "dlv_1",
};
const device: PushTarget<AcmeAudience> = {
  kind: "device",
  platform: "web",
  address: { kind: "token", token: "tok_1" },
};

test("the adapter sends to a device, a group and Acme's own audience", async () => {
  const asked: unknown[] = [];
  using server = Bun.serve({
    port: 0,
    fetch: async (request) => {
      const { pathname } = new URL(request.url);
      asked.push([pathname, request.headers.get("idempotency-key"), (await request.json()).to]);
      return Response.json({ id: "acme_1" });
    },
  });
  const acme = createAcmePush(server.url.href, "key");
  const audiences = [{ group: "depot-cairo" }, { provider: { segment: "all-drivers" } }];
  expect(await acme.send(message, device, context)).toEqual({ status: "accepted", id: "acme_1" });
  for (const audience of audiences)
    await acme.send(message, { kind: "audience", audience }, context);
  await acme.sync!({ kind: "join", group: "depot-cairo", member: device }, context);
  expect(asked).toEqual([
    ["/messages", "dlv_1", { token: "tok_1" }],
    ["/messages", "dlv_1", { group: "depot-cairo" }],
    ["/messages", "dlv_1", { segment: "all-drivers" }],
    ["/groups/depot-cairo/join", "dlv_1", { token: "tok_1" }],
  ]);
});

test.each([
  [410, { status: "gone" }],
  [429, { status: "retry", retryAfterMs: 7_000 }],
  [503, { status: "retry", retryAfterMs: 7_000 }],
  [401, { status: "refused", scope: "connection" }],
  [400, { status: "refused", scope: "message" }],
])("Acme's answer %i is an outcome", async (status, outcome) => {
  using server = Bun.serve({
    port: 0,
    fetch: () => new Response(null, { status, headers: { "retry-after": "7" } }),
  });
  const result = await createAcmePush(server.url.href, "key").send(message, device, context);
  expect(result).toMatchObject(outcome);
});

test("Firebase's service worker is one classic script that listens for pushes", async () => {
  const built = await Bun.build({
    entrypoints: [join(browser, "src/firebase-messaging-sw.ts")],
    target: "browser",
  });
  const script = await built.outputs[0]!.text();
  const events: string[] = [];
  const worker: Record<string, unknown> = {
    navigator: { cookieEnabled: true, serviceWorker: {} },
    addEventListener: (event: string) => void events.push(event),
    setTimeout,
  };
  worker.indexedDB = { open: () => ({}) };
  for (const name of ["PushManager", "Notification", "registration"]) worker[name] = {};
  for (const name of ["ServiceWorkerRegistration", "PushSubscription"])
    worker[name] = { prototype: { showNotification: 1, getKey: 1 } };
  worker.self = worker;
  runInNewContext(script, worker);
  expect(events).toContain("push");
});
