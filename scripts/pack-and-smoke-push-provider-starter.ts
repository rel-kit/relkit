/**
 * Verifies the push provider starter (`templates/push-provider-starter`) the way an author uses it:
 * packs this checkout, creates an `api` app from the packed generator, copies the starter beside it
 * with the RelKit versions it pins, which have to be the packed ones, installs it, runs its tests (the push conformance suite),
 * type-checks, builds and packs it. It then installs the packed starter, `@relkit/fcm` and
 * `@relkit/onesignal` into the app, gives each an entry of `providers.push`, and runs
 * `relkit check`, the typecheck, the migrations and a production build. Last it starts the built
 * server with keys made for this run and sends a push to a registered device through the starter's
 * runtime entry. No push names an entry of FCM or OneSignal, so nothing is sent to either.
 *
 *   bun scripts/pack-and-smoke-push-provider-starter.ts [--artifacts <packed release directory>]
 */
import { Database } from "bun:sqlite";
import { cp, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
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
import { assertStarterPins } from "./release-templates.js";

const root = resolve(import.meta.dir, "..");
const index = process.argv.indexOf("--artifacts");
const artifacts = index === -1 ? undefined : process.argv[index + 1];
const NAME = "relkit-push-provider-starter";
const ADAPTERS = ["@relkit/fcm", "@relkit/onesignal"];

const FILES: Readonly<Record<string, string>> = {
  "src/services/notifications/service.ts": `import { defineNotificationsService } from "relkit/notifications";

export const notifications = defineNotificationsService({ inbox: { live: false } });
`,
  "src/services/parcels/notifications/parcel-shipped.notification.ts": `import { defineNotification } from "relkit/notifications";
import { z } from "zod";

export const parcelShipped = defineNotification({
  input: z.object({ parcelId: z.string() }),
  content: ({ parcelId }) => ({ title: "Parcel shipped", url: \`/parcels/\${parcelId}\` }),
  channels: { push: { provider: { sound: "bell" } } },
});
`,
  "src/services/parcels/service.ts": `import { defineService } from "relkit/services";

export const parcels = defineService({ functions: ["parcels.shipParcel"] });
`,
  "src/services/parcels/functions/ship-parcel.function.ts": `import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const shipParcel = defineFunction({
  input: z.object({ parcelId: z.string() }),
  output: z.object({ push: z.string() }),
  dependencies: { notifications: ["parcels.parcelShipped"] },
  handler: async (input, context) => {
    const session = await context.auth.getSession();
    const to = session?.user.id ?? "";
    const { channels } = await context.notifications.parcels.parcelShipped.send({ to, input });
    return { push: channels.push };
  },
});
`,
  "src/routes/parcels/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: "parcels.shipParcel" });
`,
  "src/routes/devices/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: "notifications.registerDevice" });
`,
};

await Effect.runPromise(
  Effect.scoped(
    Effect.gen(function* () {
      const fixture = yield* preparePackedFixture(root, "examples", artifacts, "api", [
        "@relkit/better-auth",
        ...ADAPTERS,
      ]);
      yield* Effect.promise(() => verifyStarter(fixture));
    }),
  ),
);

/**
 * Runs the starter and app steps against the fixture's registry.
 * @param fixture - The packed registry, the released version and the created app.
 */
async function verifyStarter(fixture: SmokeFixture & { readonly version: string }): Promise<void> {
  const { registry, projectRoot: app, version } = fixture;
  const tarball = await packStarter(fixture);

  const step = smokeSteps(fixture);
  const adapters = ADAPTERS.map((name) => `${name}@${version}`);
  await step("install the adapters", "add", tarball, ...adapters, "--registry", registry);
  Object.assign(process.env, await throwawayKeys());
  try {
    await addPushEntries(app);
    await addNotificationsApp(app, step, registry, FILES);
    await step("relkit build", "x", "--no-install", "relkit", "build");
    await withBuiltServer(app, [process.execPath, "run", "--no-env-file"], (base) =>
      pushThroughStarter(app, base),
    );
    console.log(`Push provider starter passed (relkit ${version}).`);
  } catch (error) {
    // RELKIT_SMOKE_KEEP=<folder> keeps a copy of the app to debug a failure.
    const keep = process.env["RELKIT_SMOKE_KEEP"];
    if (keep !== undefined) await cp(app, keep, { recursive: true, verbatimSymlinks: true });
    throw error;
  }
}

/** Installs, tests, type-checks and packs a copy of the starter; the path of its archive. */
async function packStarter(fixture: SmokeFixture & { readonly version: string }): Promise<string> {
  const starter = join(fixture.temporary, NAME);
  await cp(join(root, "templates/push-provider-starter"), starter, { recursive: true });
  assertStarterPins(
    JSON.parse(await readFile(join(starter, "package.json"), "utf8")),
    new Map(["relkit", "@relkit/testing"].map((name) => [name, fixture.version])),
  );

  const step = smokeSteps(fixture, starter);
  await step("starter install", "install", "--registry", fixture.registry);
  await step("starter tests", "test");
  await step("starter typecheck", "run", "typecheck");
  await step("starter pack", "pm", "pack", "--destination", fixture.temporary);
  const tarball = (await readdir(fixture.temporary)).find(
    (name) => name.startsWith(`${NAME}-`) && name.endsWith(".tgz"),
  );
  if (tarball === undefined) throw new Error("bun pm pack wrote no starter tarball");
  return join(fixture.temporary, tarball);
}

/** Adds an entry for each of the three adapters to `relkit.config.ts`. */
async function addPushEntries(app: string): Promise<void> {
  const path = join(app, "relkit.config.ts");
  const config = await readFile(path, "utf8");
  const updated = config
    .replace(
      'import { defineApp } from "relkit/config";',
      `import { fcm } from "@relkit/fcm";
import { onesignal } from "@relkit/onesignal";
import { defineApp } from "relkit/config";
import { starterPush } from "${NAME}";`,
    )
    .replace(
      "export default defineApp({\n",
      `export default defineApp({
  providers: {
    push: {
      default: starterPush({ appUrl: "https://shop.example" }),
      mobile: fcm(),
      desktop: onesignal(),
    },
  },
`,
    );
  if (!updated.includes("starterPush({") || !updated.includes("@relkit/fcm"))
    throw new Error("The api template's relkit.config.ts changed shape; update this script.");
  await writeFile(path, updated);
}

/** Values the FCM and OneSignal entries can read at startup, made for this run: no account has them. */
async function throwawayKeys(): Promise<Record<string, string>> {
  const rsa = {
    name: "RSASSA-PKCS1-v1_5",
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: "SHA-256",
  };
  return {
    MOBILE_FCM_PROJECT_ID: "relkit-smoke",
    MOBILE_FCM_CLIENT_EMAIL: "smoke@relkit-smoke.iam.gserviceaccount.com",
    MOBILE_FCM_PRIVATE_KEY: await privateKeyPem(rsa),
    DESKTOP_ONESIGNAL_APP_ID: crypto.randomUUID(),
    DESKTOP_ONESIGNAL_API_KEY: crypto.randomUUID(),
    DESKTOP_ONESIGNAL_IDENTITY_KEY: await privateKeyPem({ name: "ECDSA", namedCurve: "P-256" }),
  };
}

async function privateKeyPem(algorithm: RsaHashedKeyGenParams | EcKeyGenParams): Promise<string> {
  const { privateKey } = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", privateKey));
  return `-----BEGIN PRIVATE KEY-----\n${der.toString("base64")}\n-----END PRIVATE KEY-----`;
}

/** Registers a device, sends its user a push and waits for the ID the starter gives it. */
async function pushThroughStarter(app: string, base: string): Promise<void> {
  const cookie = await signUp(base);
  const registered = await postJson(
    `${base}/devices`,
    {
      installationId: crypto.randomUUID(),
      adapter: "starter-memory-push",
      platform: "web",
      address: { kind: "token", token: "smoke-device" },
    },
    cookie,
  );
  if (registered.status !== 200)
    throw new Error(`POST /devices answered ${registered.status} ${await registered.text()}`);
  const sent = await postJson(`${base}/parcels`, { parcelId: "prc_1042" }, cookie);
  const shipped = await sent.text();
  if (sent.status !== 200) throw new Error(`POST /parcels answered ${sent.status} ${shipped}`);

  const database = new Database(join(app, ".relkit/state/app.sqlite"), { readonly: true });
  try {
    const deliveries = database.query("select state, provider_id from notifications_deliveries");
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      const rows = JSON.stringify(deliveries.all());
      if (rows === '[{"state":"sent","provider_id":"starter_1"}]') {
        console.log("passed: the built server sent the push through the starter (starter_1)");
        return;
      }
      await Bun.sleep(250);
    }
    throw new Error(`The push was not sent in 30 seconds: ${JSON.stringify(deliveries.all())}`);
  } finally {
    database.close();
  }
}
