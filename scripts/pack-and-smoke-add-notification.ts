/**
 * Verifies `relkit add notification --provider fcm` the way a developer uses it: packs this
 * checkout, creates an `api` app from the packed generator, adds sign-in and one notification with
 * the packed CLI, runs `relkit check`, the typecheck, the migrations and a production build, and
 * starts the built server on Bun and on Node. On each a user signs up, registers a device and is
 * sent the notification, which has to be in the inbox and to wait as one push. The push is an hour
 * away and the FCM keys are made for this run, so nothing is sent to Firebase.
 *
 *   bun scripts/pack-and-smoke-add-notification.ts [--artifacts <packed release directory>]
 */
import { Database } from "bun:sqlite";
import { cp, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { preparePackedFixture } from "./dev-readiness/packed-fixture.js";
import {
  addSignIn,
  finishNotificationsApp,
  postJson,
  relkitSteps,
  signUp,
  smokeSteps,
  withBuiltServer,
  type SmokeFixture,
} from "./pack-and-smoke-notifications-support.js";
import { fcmKeys } from "./pack-and-smoke-push-keys.js";

const root = resolve(import.meta.dir, "..");
const index = process.argv.indexOf("--artifacts");
const artifacts = index === -1 ? undefined : process.argv[index + 1];
const NOTIFICATION = "src/services/hello/notifications/order-shipped.notification.ts";

/** What an application writes by hand: a function that sends, and its route. */
const FILES: Readonly<Record<string, string>> = {
  "src/services/hello/functions/ship-order.function.ts": `import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const shipOrder = defineFunction({
  input: z.object({ name: z.string() }),
  output: z.object({ inbox: z.string(), push: z.string() }),
  dependencies: { notifications: ["hello.orderShipped"] },
  handler: async (input, context) => {
    const session = await context.auth.getSession();
    const to = session?.user.id ?? "";
    const { channels } = await context.notifications.hello.orderShipped.send({ to, input });
    return { inbox: channels.inbox, push: channels.push };
  },
});
`,
  "src/routes/shipments/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: "hello.shipOrder" });
`,
};

await Effect.runPromise(
  Effect.scoped(
    Effect.gen(function* () {
      const fixture = yield* preparePackedFixture(root, "examples", artifacts, "api", [
        "@relkit/better-auth",
        "@relkit/fcm",
        "@relkit/redis",
      ]);
      yield* Effect.promise(async () => {
        try {
          await verifyAddedNotification(fixture);
        } catch (error) {
          // RELKIT_SMOKE_KEEP=<folder> keeps a copy of the app to debug a failure.
          const keep = process.env["RELKIT_SMOKE_KEEP"];
          if (keep !== undefined)
            await cp(fixture.projectRoot, keep, { recursive: true, verbatimSymlinks: true });
          throw error;
        }
      });
    }),
  ),
);

/**
 * Runs the steps against the fixture's registry.
 * @param fixture - The packed registry and the created app.
 */
async function verifyAddedNotification(fixture: SmokeFixture): Promise<void> {
  const { registry, projectRoot: app } = fixture;
  const step = smokeSteps(fixture);
  const relkit = relkitSteps(step);

  Object.assign(process.env, await fcmKeys("FCM"));
  await addSignIn(step, registry);
  await relkit(
    ...["add", "notification", "Order Shipped", "--service", "hello"],
    ...["--provider", "fcm", "--no-install"],
  );
  await step("install the adapter", "install", "--registry", registry);
  await edit(app, NOTIFICATION, "push: true", 'push: { after: "1 hour" }');
  // The live inbox needs Redis, which this check does not start; the command's note says so.
  await edit(
    app,
    "src/services/notifications/service.ts",
    "defineNotificationsService()",
    "defineNotificationsService({ inbox: { live: false } })",
  );
  await edit(app, "relkit.config.ts", /import \{ redis \} from "@relkit\/redis";\n/, "");
  await edit(app, "relkit.config.ts", /cache: \{ default: redis\(\) \},?\s*/, "");
  await edit(
    app,
    "src/services/hello/service.ts",
    '"hello.hello"',
    '"hello.hello", "hello.shipOrder"',
  );
  await finishNotificationsApp(app, step, FILES);

  await relkit("build", "--runtime", "bun");
  await withBuiltServer(app, [process.execPath, "run", "--no-env-file"], (base) =>
    sendToDevice(app, base),
  );
  console.log("passed: the built server on Bun stored the notification and its push");
  await relkit("build", "--runtime", "node");
  await withBuiltServer(app, ["node"], (base) => sendToDevice(app, base));
  console.log("passed: the built server on Node stored the notification and its push");
}

/** Changes one place of a generated file, or says that the generator writes it otherwise now. */
async function edit(app: string, path: string, from: string | RegExp, to: string): Promise<void> {
  const text = await readFile(join(app, path), "utf8");
  const changed = text.replace(from, to);
  if (changed === text) throw new Error(`${path} has no ${from}; update this script.`);
  await writeFile(join(app, path), changed);
}

/** Registers a device through the generated route, sends, and reads the inbox and the push. */
async function sendToDevice(app: string, base: string): Promise<void> {
  const cookie = await signUp(base);
  const registered = await postJson(
    `${base}/notifications/devices`,
    {
      installationId: crypto.randomUUID(),
      adapter: "fcm",
      platform: "web",
      address: { kind: "token", token: `smoke-device-${new URL(base).port}` },
    },
    cookie,
  );
  if (registered.status !== 200)
    throw new Error(`The device answered ${registered.status} ${await registered.text()}`);
  const sent = await postJson(`${base}/shipments`, { name: "Ada" }, cookie);
  const shipped = await sent.text();
  if (sent.status !== 200 || shipped !== '{"inbox":"stored","push":"queued"}')
    throw new Error(`POST /shipments answered ${sent.status} ${shipped}`);

  const inbox = await fetch(`${base}/notifications?limit=5`, { headers: { cookie } });
  const answer = await inbox.text();
  if (inbox.status !== 200 || !answer.includes('"title":"Hello, Ada"'))
    throw new Error(`GET /notifications answered ${inbox.status} ${answer}`);
  const database = new Database(join(app, ".relkit/state/app.sqlite"), { readonly: true });
  try {
    const states = database.query("select state from notifications_deliveries order by rowid");
    const last = JSON.stringify(states.all().at(-1));
    if (last !== '{"state":"pending"}') throw new Error(`The push is ${last}, not pending.`);
  } finally {
    database.close();
  }
}
