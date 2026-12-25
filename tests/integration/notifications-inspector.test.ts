/**
 * The bridge of a running application as the Inspector's Notifications page uses it (Labs, design
 * D16): it previews without a trace in the tables, sends the way a handler does, shows a refused
 * `join` with its reason, and never gives an address, a token or a key away.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { DIALECTS } from "./imported-service-dialects.ts";
import { GROUP_FILES, groupsClient } from "./notifications-groups-app.ts";
import { PUSH_CONFIG } from "./notifications-push-adapters.ts";
import { eventually, startPushStub, type PushStub } from "./notifications-push-stub.ts";
import { APPLICATION_ENV } from "./notifications-server-app.ts";
import {
  notificationsDevServer,
  type NotificationsServer,
} from "./notifications-server-fixture.ts";

const TOKEN = "token-of-the-browser";
const USER = "user-of-the-parcel";
const files = {
  ...GROUP_FILES,
  "relkit.config.ts": PUSH_CONFIG.replace(
    "  providers:",
    "  inspector: { enabled: true },\n  providers:",
  ),
};
const input = { placed: "2026-12-24" };

let stub: PushStub;
let local: NotificationsServer;
let sending: NotificationsServer;
/** Everything the bridge answered, for the last test. */
const answered: string[] = [];

beforeAll(async () => {
  stub = startPushStub();
  // The bridge calls as the page of a loopback BETTER_AUTH_URL, and these servers pick their port.
  const auth = { BETTER_AUTH_URL: "https://shop.example.com" };
  const keys = { BEACON_KEY: "", HERALD_KEY: "", HERALD_IDENTITY_KEY: "", FLARE_KEY: "" };
  local = await notificationsDevServer(DIALECTS[0]!, { files, env: { ...auth, ...keys } });
  sending = await notificationsDevServer(DIALECTS[0]!, {
    files,
    env: { ...auth, ...stub.env },
    flags: ["--send-push"],
  });
  for (const server of [local, sending]) await register(server);
}, 300_000);
afterAll(async () => {
  await local?.stop();
  await sending?.stop();
  stub?.stop();
});

const register = async (server: NotificationsServer) => {
  const { status } = await server.request(USER, "POST", "/devices", {
    installationId: crypto.randomUUID(),
    adapter: "beacon",
    platform: "web",
    address: { kind: "token", token: TOKEN },
  });
  expect(status, server.output().slice(-2_000)).toBe(200);
};

/** Calls the application through the private bridge, as the Inspector does. */
async function bridge(server: NotificationsServer, path: string, body?: object) {
  const folder = join(server.root, ".relkit/connections");
  const [file] = await readdir(folder);
  const session = JSON.parse(await readFile(join(folder, file!), "utf8")) as Record<string, string>;
  const headers = {
    authorization: `Bearer ${session["token"]}`,
    "content-type": "application/json",
    "x-relkit-project-id": session["projectId"]!,
    "x-relkit-session-id": session["sessionId"]!,
  };
  const url = `${session["endpoint"]}/_relkit/v1`;
  const call = async (target: string, init: RequestInit = {}) => {
    const response = await fetch(`${url}${target}`, {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string>) },
    });
    const text = await response.text();
    answered.push(text);
    return { status: response.status, body: JSON.parse(text) as Record<string, any> };
  };
  if (body === undefined) return call(path);
  const { generationId, graphHash } = (await call("/graph")).body;
  return call(path, {
    method: "POST",
    headers: { "x-relkit-generation-id": generationId },
    body: JSON.stringify({ generationId, graphHash, idempotencyKey: crypto.randomUUID(), ...body }),
  });
}

const rowsOf = async (server: NotificationsServer) =>
  (await server.query("select id from alerts_items")).length;
const deliveries = async (server: NotificationsServer, query = "") =>
  (await bridge(server, `/runtime/notifications/deliveries${query}`)).body.deliveries.deliveries;

test("the graph and a notification say where its push goes", async () => {
  const { body } = await bridge(local, "/notifications");
  expect(body.items.map(({ id }: { id: string }) => id)).toContain("orders.campaign");
  const read = async (server: NotificationsServer) =>
    (await bridge(server, "/runtime/notifications/orders.placed")).body.notification;
  expect(await read(local)).toMatchObject({
    channels: ["inbox", "push"],
    locales: ["en", "ar"],
    input: { properties: { large: {} } },
    push: { destination: "outbox", entry: "default", after: "2 minutes", ttl: "1 hour" },
  });
  expect((await read(sending)).push).toMatchObject({ destination: "entry", adapter: "beacon" });
});

test("a preview writes each channel in a language, and stores nothing", async () => {
  const before = await rowsOf(local);
  const path = "/actions/notifications/orders.placed/preview";
  const { body } = await bridge(local, path, { input, locale: "ar" });
  expect(body.preview).toMatchObject({
    locale: "ar",
    inbox: { title: "تم الطلب", body: "inbox 2026", url: "/orders/1" },
    push: { body: "push 2026", urgency: "active", collapseKey: "order-2026" },
  });
  const broadcast = await bridge(local, "/actions/notifications/orders.post/preview", {
    input: {},
  });
  expect(broadcast.body.preview).toMatchObject({ inbox: null, push: { title: "A new post" } });
  // The provider of a herald gets every language, so its preview in one is refused for another.
  for (const [name, large] of Object.entries({ placed: "push", herald: "ar" })) {
    const given = { input: { ...input, large } };
    const { body: refused } = await bridge(local, path.replace("placed", name), given);
    expect(refused.error).toBe("RELKIT_NOTIFICATION_PAYLOAD_TOO_LARGE");
  }
  const invalid = await bridge(local, path, { input: {} });
  expect(invalid.body.cause.issues).toMatchObject([{ path: ["placed"] }]);
  expect(await rowsOf(local)).toBe(before);
});

test("a test send is refused unconfirmed, with an invalid input and for a broadcast", async () => {
  const before = await rowsOf(sending);
  const send = (name: string, body: object) =>
    bridge(sending, `/actions/notifications/orders.${name}/send`, { userId: USER, ...body });
  const unconfirmed = await send("arrived", { input });
  expect(unconfirmed).toMatchObject({
    status: 428,
    body: { error: "RELKIT_INSPECTOR_NOTIFICATION_SEND_UNCONFIRMED" },
  });
  expect((await send("arrived", { input: {}, confirmed: true })).body.cause.code).toBe(
    "validation",
  );
  const broadcast = await send("post", { input: {}, confirmed: true });
  expect(broadcast.body.error).toBe("RELKIT_INSPECTOR_NOTIFICATION_BROADCAST");
  expect(await rowsOf(sending)).toBe(before);
  expect(stub.calls).toEqual([]);
});

test("a confirmed one takes the way of a handler's send, to the outbox or the provider", async () => {
  const path = "/actions/notifications/orders.arrived/send";
  const body = { input, userId: USER, confirmed: true };
  const { sent } = (await bridge(local, path, body)).body;
  expect(sent).toMatchObject({ inbox: "stored", push: "queued" });
  const outbox = await eventually(
    async () => (await bridge(local, "/runtime/notifications/outbox")).body.outbox,
    ({ pushes }) => pushes.length === 1,
  );
  expect(outbox.pushes).toMatchObject([
    {
      notification: "orders.arrived",
      userId: USER,
      device: { platform: "web" },
      body: "push 2026",
    },
  ]);

  await bridge(sending, path, body);
  const [delivery] = await eventually(
    () => deliveries(sending, "?notification=orders.arrived"),
    ([row]) => row?.state === "sent",
  );
  expect(stub.calls).toHaveLength(1);
  expect(delivery).toMatchObject({
    kind: "push",
    notification: "orders.arrived",
    entry: "default",
    attempts: 1,
    userId: USER,
    device: { adapter: "beacon", platform: "web", lastSeenAt: expect.any(String) },
    lastError: null,
  });
  expect((await bridge(sending, "/runtime/notifications/outbox")).body.outbox).toMatchObject({
    available: false,
    reason: expect.stringContaining("--send-push"),
  });
});

test("a refused join is listed with its reason, and one that waits with its group", async () => {
  stub.answerWith(({ entry, change }) =>
    entry === "users"
      ? { status: "refused", scope: "message", reason: "The plan has no tags" }
      : { status: "retry", reason: `No topic for ${JSON.stringify(change ?? "all")}` },
  );
  const app = groupsClient(sending, "sqlite");
  await app.add("depot", USER);
  await app.act("/announce", { name: "post", input: {}, to: { group: "depot" } });
  const listed = await eventually(
    () => deliveries(sending),
    (rows) => rows.filter(({ lastError }: { lastError: unknown }) => lastError).length === 3,
  );
  const none = { kind: "join", notification: null, itemId: null, userId: USER, to: null };
  expect(listed).toContainEqual(
    expect.objectContaining({ ...none, entry: "users", state: "failed", nextAt: null }),
  );
  expect(listed).toContainEqual(
    expect.objectContaining({
      ...none,
      state: "pending",
      attempts: 1,
      group: "depot",
      device: { adapter: "beacon", platform: "web", lastSeenAt: expect.any(String) },
      lastError: expect.stringContaining("[removed]"),
      nextAt: expect.any(String),
    }),
  );
  expect(listed).toContainEqual(
    expect.objectContaining({
      kind: "push",
      notification: "orders.post",
      userId: null,
      to: { group: "depot" },
    }),
  );
});

test("the public port has none of these paths", async () => {
  for (const path of ["/notifications", "/runtime/notifications/outbox"]) {
    const answer = await fetch(`${sending.origin}/_relkit/v1${path}`);
    expect(answer.status).toBe(404);
  }
});

test("no address and no key was in an answer", () => {
  const text = answered.join("\n");
  expect(text).toContain(USER);
  const hash = createHash("sha256").update(TOKEN).digest("hex");
  const { BEACON_KEY, HERALD_IDENTITY_KEY } = APPLICATION_ENV;
  for (const secret of [TOKEN, hash, BEACON_KEY, HERALD_IDENTITY_KEY])
    expect(text).not.toContain(secret);
});
