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
import { cp, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Effect } from "effect";
import { preparePackedFixture } from "./dev-readiness/packed-fixture.js";
import { runCommand } from "./pack-and-smoke-create-relkit-support.js";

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
async function verifyNotifications(fixture: {
  readonly temporary: string;
  readonly projectRoot: string;
  readonly registry: string;
}): Promise<void> {
  const { registry, projectRoot: app } = fixture;
  // Made for this run and kept in this process: the app is a throwaway on 127.0.0.1.
  process.env["BETTER_AUTH_SECRET"] = crypto.randomUUID() + crypto.randomUUID();
  process.env["BETTER_AUTH_URL"] = "http://127.0.0.1:3000";
  const step = async (label: string, ...args: string[]) => {
    const started = Date.now();
    await runCommand(args, app, registry, join(fixture.temporary, "notifications-cache"));
    console.log(`passed: ${label} (${Math.round((Date.now() - started) / 1000)} s)`);
  };
  const relkit = (...args: string[]) =>
    step(`relkit ${args.join(" ")}`, "x", "--no-install", "relkit", ...args);

  try {
    await relkit("add", "database");
    // With an install, `add auth` checks the project before its entities are generated, and fails.
    await relkit("add", "auth", "--no-install");
    await step("install sign-in", "install", "--registry", registry);
    await relkit("auth", "generate");
    for (const [path, text] of Object.entries(FILES)) {
      await mkdir(dirname(join(app, path)), { recursive: true });
      await writeFile(join(app, path), text);
    }
    await relkit("db", "migrate", "create");
    await relkit("db", "migrate", "up");
    await relkit("check");
    await step("app typecheck", "run", "typecheck");
    await relkit("build", "--runtime", "bun");
    await readInbox(app, "Bun", [process.execPath, "run", "--no-env-file"]);
    await relkit("build", "--runtime", "node");
    await readInbox(app, "Node", ["node"]);
  } catch (error) {
    // RELKIT_SMOKE_KEEP=<folder> keeps a copy of the app to debug a failure.
    const keep = process.env["RELKIT_SMOKE_KEEP"];
    if (keep !== undefined) await cp(app, keep, { recursive: true, verbatimSymlinks: true });
    throw error;
  }
}

/** Starts the built server on a runtime and reads the inbox without and with a session. */
async function readInbox(app: string, runtime: string, command: readonly string[]): Promise<void> {
  const probe = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const port = probe.port ?? 0;
  await probe.stop(true);
  const base = `http://127.0.0.1:${port}`;
  const child = Bun.spawn([...command, ".relkit/build/server/index.js"], {
    cwd: app,
    env: { ...process.env, NODE_ENV: "production", PORT: String(port), BETTER_AUTH_URL: base },
    stdout: "inherit",
    stderr: "inherit",
  });
  try {
    await untilReady(base, child);
    const refused = await fetch(`${base}/inbox`);
    if (refused.status !== 401)
      throw new Error(`GET /inbox without a session answered ${refused.status}, not 401.`);

    const signedUp = await fetch(`${base}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({
        name: "Ada",
        email: `ada-${port}@example.com`,
        password: crypto.randomUUID(),
      }),
    });
    const cookie = signedUp.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    const sent = await fetch(`${base}/parcels`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base, cookie },
      body: JSON.stringify({ parcelId: "prc_1042" }),
    });
    const shipped = await sent.text();
    if (sent.status !== 200 || shipped !== '{"inbox":"stored"}')
      throw new Error(`POST /parcels answered ${sent.status} ${shipped}`);
    const inbox = await fetch(`${base}/inbox?limit=5`, { headers: { cookie } });
    const answer = await inbox.text();
    if (inbox.status !== 200 || !answer.includes('"url":"/parcels/prc_1042"'))
      throw new Error(`GET /inbox?limit=5 answered ${inbox.status} ${answer}`);
    console.log(`passed: the built server on ${runtime} stored a notification in a user's inbox`);
  } finally {
    child.kill();
    await child.exited;
  }
}

/** Waits up to a minute for the server's readiness route. */
async function untilReady(base: string, child: Bun.Subprocess): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`The server exited with ${child.exitCode}.`);
    const ready = await fetch(`${base}/_relkit/v1/health/ready`).catch(() => undefined);
    if (ready?.status === 200) return;
    await Bun.sleep(250);
  }
  throw new Error("The server was not ready within 60 seconds.");
}
