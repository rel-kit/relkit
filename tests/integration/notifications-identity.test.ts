/**
 * `getPushIdentity` in built servers (Labs, design D25), with an adapter that declares an identity: the
 * token names the signed-in user, the key is needed where the entry sends, and it is written nowhere.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { DIALECTS } from "./imported-service-dialects.ts";
import { GROUP_FILES } from "./notifications-groups-app.ts";
import { PUSH_CONFIG } from "./notifications-push-adapters.ts";
import { eventually } from "./notifications-push-stub.ts";
import {
  notificationsServer,
  startBuilt,
  type NotificationsServer,
  type Running,
} from "./notifications-server-fixture.ts";

interface Identity {
  readonly userId?: string;
  readonly token?: string;
  readonly expiresAt?: string;
}

const KEY = "an-identity-key-of-the-notification-tests";
// The process that answers requests signs too, whether or not it delivers.
const env = { RELKIT_WORKER_ROLE: "api" };

let server: NotificationsServer;
beforeAll(async () => {
  server = await notificationsServer(DIALECTS[0]!, { files: GROUP_FILES, env });
}, 300_000);
afterAll(() => server?.stop());

const ask = (user: string | null, input: object) =>
  server.request<Identity>(user, "POST", "/push/identity", input);

/** Asks another process of the same build. */
const askOf = async ({ origin }: Running) => {
  const response = await fetch(`${origin}/push/identity`, {
    method: "POST",
    headers: { "content-type": "application/json", origin, cookie: "user=ada" },
    body: JSON.stringify({ adapter: "herald" }),
  });
  return { status: response.status, text: await response.text() };
};

test("the token names the caller, for ten minutes at most", async () => {
  const { status, body } = await ask("ada", { adapter: "herald" });
  expect(status, server.output().slice(-2_000)).toBe(200);
  expect(body).toMatchObject({ userId: "ada", token: "proof-of-ada" });
  const left = Date.parse(body.expiresAt!) - Date.now();
  expect(left).toBeGreaterThan(0);
  expect(left).toBeLessThanOrEqual(600_000);
  expect((await ask("bo", { adapter: "herald", connection: "users" })).body.token).toBe(
    "proof-of-bo",
  );
});

test("a body that names a user changes nothing, and a caller without a session is refused", async () => {
  const named = await ask("ada", { adapter: "herald", userId: "bo", user: "bo" });
  expect(named.body).toMatchObject({ userId: "ada", token: "proof-of-ada" });
  expect((await ask(null, { adapter: "herald" })).status).toBe(401);
});

test("an adapter that signs nothing gives the ID alone, and an unknown one is refused", async () => {
  expect((await ask("ada", { adapter: "beacon" })).body).toEqual({ userId: "ada" });
  expect((await ask("ada", { adapter: "other" })).status).toBe(409);
  expect((await ask("ada", { adapter: "herald", connection: "default" })).status).toBe(409);
});

test("a key the adapter cannot read is in no answer and in no line", async () => {
  const broken = await startBuilt(server.root, {
    ...server.environment,
    HERALD_IDENTITY_KEY: `broken ${KEY}`,
  });
  try {
    const { status, text } = await askOf(broken);
    expect(status).toBe(500);
    // What a server wrote before its answer can arrive after it.
    await eventually(broken.output, (output) =>
      output.includes("providers.push.users could not sign the identity"),
    );
    expect(text + broken.output()).not.toContain(KEY);
  } finally {
    await broken.stop();
  }
});

test("a server that sends does not start without the key, and names it", async () => {
  const started = startBuilt(
    server.root,
    { ...server.environment, HERALD_IDENTITY_KEY: "" },
    5_000,
  );
  await expect(started).rejects.toThrow("HERALD_IDENTITY_KEY");
}, 60_000);

test("neither the key nor a token was written by any of them", () => {
  expect(server.output()).not.toContain(KEY);
  expect(server.output()).not.toContain("proof-of");
  // A line for an entry that is turned off, and this one is not.
  expect(server.output()).not.toContain("RELKIT_NOTIFICATION_IDENTITY");
});

test("an entry that is turned off says so at the start, once, and gives the ID alone", async () => {
  const off = await notificationsServer(DIALECTS[0]!, {
    files: {
      ...GROUP_FILES,
      "relkit.config.ts": PUSH_CONFIG.replace("herald()", "herald({ identityKey: false })"),
    },
    env: { ...env, HERALD_IDENTITY_KEY: "" },
  });
  try {
    const { body } = await off.request("ada", "POST", "/push/identity", { adapter: "herald" });
    expect(body).toEqual({ userId: "ada" });
    await off.request("bo", "POST", "/push/identity", { adapter: "herald" });
    const lines = await eventually(
      () =>
        off
          .output()
          .split("\n")
          .filter((line) => line.includes("has identityKey: false")),
      (found) => found.length > 0,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("The entry providers.push.users has identityKey: false");
  } finally {
    await off.stop();
  }
}, 300_000);
