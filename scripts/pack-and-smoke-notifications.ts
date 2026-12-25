/**
 * Verifies the built-in notifications service the way a developer adds it: packs this checkout,
 * creates an `api` app from the packed generator outside the workspace, adds a database and sign-in
 * with the packed CLI, mounts the service without its live channel, which needs Redis, beside one
 * notification, a function that sends it and a route to the inbox, and runs `relkit check`, the typecheck, the migrations and a production
 * build. Last it starts the built server on Bun and on Node, and on each signs a user up, sends them
 * the notification and reads it in the inbox, which refuses a caller without a session.
 *
 *   bun scripts/pack-and-smoke-notifications.ts [--artifacts <packed release directory>]
 */
import { cp } from "node:fs/promises";
import { resolve } from "node:path";
import { Effect } from "effect";
import { preparePackedFixture } from "./dev-readiness/packed-fixture.js";
import {
  addNotificationsApp,
  postJson,
  signUp,
  smokeSteps,
  withBuiltServer,
  type SmokeFixture,
} from "./pack-and-smoke-notifications-support.js";

const root = resolve(import.meta.dir, "..");
const index = process.argv.indexOf("--artifacts");
const artifacts = index === -1 ? undefined : process.argv[index + 1];

const FILES: Readonly<Record<string, string>> = {
  "src/services/notifications/service.ts": `import { defineNotificationsService } from "relkit/notifications";

export const notifications = defineNotificationsService({ inbox: { live: false } });
`,
  "src/services/parcels/notifications/parcel-shipped.notification.ts": `import { defineNotification } from "relkit/notifications";
import { z } from "zod";

export const parcelShipped = defineNotification({
  input: z.object({ parcelId: z.string() }),
  content: ({ parcelId }) => ({ title: "Parcel shipped", url: \`/parcels/\${parcelId}\` }),
});
`,
  "src/services/parcels/service.ts": `import { defineService } from "relkit/services";

export const parcels = defineService({ functions: ["parcels.shipParcel"] });
`,
  "src/services/parcels/functions/ship-parcel.function.ts": `import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const shipParcel = defineFunction({
  input: z.object({ parcelId: z.string() }),
  output: z.object({ inbox: z.string() }),
  dependencies: { notifications: ["parcels.parcelShipped"] },
  handler: async (input, context) => {
    const session = await context.auth.getSession();
    const to = session?.user.id ?? "";
    const { channels } = await context.notifications.parcels.parcelShipped.send({ to, input });
    return { inbox: channels.inbox };
  },
});
`,
  "src/routes/parcels/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: "parcels.shipParcel" });
`,
  "src/routes/inbox/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ GET: "notifications.listInbox" });
`,
};

await Effect.runPromise(
  Effect.scoped(
    Effect.gen(function* () {
      const fixture = yield* preparePackedFixture(root, "examples", artifacts, "api", [
        "@relkit/better-auth",
      ]);
      yield* Effect.promise(() => verifyNotifications(fixture));
    }),
  ),
);

/**
 * Runs the steps against the fixture's registry.
 * @param fixture - The packed registry and the created app.
 */
async function verifyNotifications(fixture: SmokeFixture): Promise<void> {
  const { registry, projectRoot: app } = fixture;
  const step = smokeSteps(fixture);
  const build = (runtime: string) =>
    step(
      `relkit build on ${runtime}`,
      "x",
      "--no-install",
      "relkit",
      "build",
      "--runtime",
      runtime,
    );

  try {
    await addNotificationsApp(app, step, registry, FILES);
    await build("bun");
    await withBuiltServer(app, [process.execPath, "run", "--no-env-file"], readInbox);
    console.log("passed: the built server on Bun stored a notification in a user's inbox");
    await build("node");
    await withBuiltServer(app, ["node"], readInbox);
    console.log("passed: the built server on Node stored a notification in a user's inbox");
  } catch (error) {
    // RELKIT_SMOKE_KEEP=<folder> keeps a copy of the app to debug a failure.
    const keep = process.env["RELKIT_SMOKE_KEEP"];
    if (keep !== undefined) await cp(app, keep, { recursive: true, verbatimSymlinks: true });
    throw error;
  }
}

/** Reads the inbox without and with a session. */
async function readInbox(base: string): Promise<void> {
  const refused = await fetch(`${base}/inbox`);
  if (refused.status !== 401)
    throw new Error(`GET /inbox without a session answered ${refused.status}, not 401.`);

  const cookie = await signUp(base);
  const sent = await postJson(`${base}/parcels`, { parcelId: "prc_1042" }, cookie);
  const shipped = await sent.text();
  if (sent.status !== 200 || shipped !== '{"inbox":"stored"}')
    throw new Error(`POST /parcels answered ${sent.status} ${shipped}`);

  const inbox = await fetch(`${base}/inbox?limit=5`, { headers: { cookie } });
  const answer = await inbox.text();
  if (inbox.status !== 200 || !answer.includes('"url":"/parcels/prc_1042"'))
    throw new Error(`GET /inbox?limit=5 answered ${inbox.status} ${answer}`);
}
