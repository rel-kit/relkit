/**
 * Pushes under `relkit dev` (Labs, design D12): each one is stored in the local outbox and no
 * provider is called or asked for its key; with `--send-push` each goes through its entry, whose
 * variables are then required.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { OutboxPush } from "relkit/providers-local";
import { DIALECTS } from "./imported-service-dialects.ts";
import { PUSH_CONFIG } from "./notifications-push-adapters.ts";
import { PUSH_FILES } from "./notifications-push-app.ts";
import { GROUP_FILES, groupsClient } from "./notifications-groups-app.ts";
import { eventually, startPushStub, type PushStub } from "./notifications-push-stub.ts";
import { recordedWith } from "./notifications-recorded.ts";
import { APPLICATION_ENV, routes } from "./notifications-server-app.ts";
import {
  notificationsDevServer,
  type NotificationsServer,
} from "./notifications-server-fixture.ts";

const HERALD = "src/services/orders/notifications/herald.notification.ts";
const SQLITE = DIALECTS[0]!;
const NO_KEYS = { BEACON_KEY: "", HERALD_KEY: "", HERALD_IDENTITY_KEY: "", FLARE_KEY: "" };
const TOKEN = "token-of-the-browser";
const USER = "user-of-the-parcel";
const MEMBER = "member-of-the-night-shift";
const MEMBER_TOKEN = "token-of-the-member";
const IDENTITY_KEY = APPLICATION_ENV.HERALD_IDENTITY_KEY;
const LINE = "pushes go to the local outbox and are not sent; relkit dev --send-push";

const place = async (server: NotificationsServer, name: string, user: string) => {
  const answer = await server.request<readonly { channels: { push: string } }[]>(
    "ada",
    "POST",
    "/place",
    { name, to: [user] },
  );
  expect(answer.status, server.output().slice(-2_000)).toBe(200);
  return answer.body[0]!.channels.push;
};
const register = async (server: NotificationsServer, user: string) => {
  const answer = await server.request(user, "POST", "/devices", {
    installationId: crypto.randomUUID(),
    adapter: "beacon",
    platform: "web",
    address: { kind: "token", token: TOKEN },
  });
  expect(answer.status, server.output().slice(-2_000)).toBe(200);
};

const outbox = async (server: NotificationsServer) => {
  const file = join(server.root, ".relkit/state/push/outbox.json");
  const { pushes } = JSON.parse(await readFile(file, "utf8").catch(() => '{ "pushes": [] }')) as {
    readonly pushes: readonly OutboxPush[];
  };
  return pushes;
};

/** The stored pushes of a user, once there is one. */
const storedFor = (server: NotificationsServer, user: string) =>
  eventually(
    async () => (await outbox(server)).filter(({ userId }) => userId === user),
    (pushes) => pushes.length > 0,
  );

describe("without the flag", () => {
  let server: NotificationsServer;
  beforeAll(async () => {
    server = await notificationsDevServer(SQLITE, { files: GROUP_FILES, env: NO_KEYS });
  }, 300_000);
  afterAll(async () => {
    expect(server?.output() ?? "").not.toContain("PUSH_PROVIDER_CALLED");
    await server?.stop();
  });

  test("the server starts without the keys and says where pushes go", async () => {
    await eventually(server.output, (output) =>
      output.includes(`${LINE} sends them through providers.push.default`),
    );
  });

  test("a push to a device is stored with what it shows, and without the address", async () => {
    await register(server, USER);
    expect(await place(server, "arrived", USER)).toBe("queued");
    const stored = await storedFor(server, USER);
    expect(stored).toMatchObject([
      {
        notification: "orders.arrived",
        entry: "default",
        device: { platform: "web" },
        noDevice: false,
        title: "Order placed",
        body: "push 2026",
        url: "/orders/1",
      },
    ]);
    expect(JSON.stringify(stored)).not.toContain(TOKEN);
    // The row is settled a moment after the outbox has the push.
    const rows = await eventually(
      () => server.query(`select state, message from alerts_deliveries where user_id = '${USER}'`),
      ([row]) => row?.["state"] !== "sending",
    );
    expect(rows).toEqual([{ state: "sent", message: null }]);
  }, 30_000);

  test('a push to a user with no device is stored and marked "no device"', async () => {
    expect(await place(server, "arrived", "visitor")).toBe("noDevice");
    expect(await storedFor(server, "visitor")).toMatchObject([
      { entry: "default", device: null, noDevice: true, title: "Order placed" },
    ]);
  }, 30_000);

  test("a push through a provider that holds the devices is stored for its user", async () => {
    expect(await place(server, "herald", "reader")).toBe("queued");
    expect(await storedFor(server, "reader")).toMatchObject([
      { entry: "users", device: null, noDevice: false },
    ]);
  }, 30_000);

  test("a broadcast is stored with its audience, and its text in every language", async () => {
    const app = groupsClient(server, "sqlite");
    await app.act("/announce", { name: "post", input: {}, to: { group: "depot" } });
    const to = { provider: { included_segments: ["Active"] } };
    await app.act("/announce", { name: "campaign", input: {}, to });
    const stored = await eventually(
      async () => {
        const pushes = await outbox(server);
        return pushes.filter(({ audience }) => audience !== null);
      },
      (pushes) => pushes.length === 2,
    );
    expect(stored).toMatchObject([
      {
        entry: "default",
        userId: null,
        device: null,
        noDevice: false,
        audience: { group: "depot" },
      },
      { entry: "users", audience: to, localized: { ar: { title: "مقال جديد" } } },
    ]);
  }, 30_000);

  test("a change of a group and a removed user are stored here, and queue no call", async () => {
    const app = groupsClient(server, "sqlite");
    await app.add("depot", USER);
    expect(
      await server.query(`select user_id from alerts_memberships where group_name = 'depot'`),
    ).toEqual([{ user_id: USER }]);
    expect(await server.query("select id from alerts_deliveries where kind <> 'push'")).toEqual([]);
    await app.act("/accounts", { userId: USER });
    expect(
      await server.query(`select id from alerts_deliveries where user_id = '${USER}'`),
    ).toEqual([]);
  }, 30_000);

  test("a browser gets its user's ID without a proof, and no line says so", async () => {
    const { body } = await server.request(USER, "POST", "/push/identity", { adapter: "herald" });
    expect(body).toEqual({ userId: USER });
    expect(server.output()).not.toContain("RELKIT_NOTIFICATION_IDENTITY");
  });
});

test("an application without a push entry starts, and its pushes appear in the outbox", async () => {
  const config = PUSH_CONFIG.replace(/ {2}providers:.*\n/u, "").replace(
    /import \{ beacon.*\n/u,
    "",
  );
  // Without the entry "users" its notification does not compile.
  const files = {
    ...PUSH_FILES,
    [HERALD]: PUSH_FILES[HERALD].replace('push: { connection: "users" }', "push: true"),
    "relkit.config.ts": config,
  };
  const server = await notificationsDevServer(SQLITE, { files, env: NO_KEYS });
  try {
    await eventually(server.output, (output) =>
      output.includes(`${LINE} needs a push entry in providers`),
    );
    await place(server, "arrived", "visitor");
    expect(await storedFor(server, "visitor")).toMatchObject([{ entry: null, noDevice: true }]);
  } finally {
    await server.stop();
  }
}, 300_000);

describe("with --send-push", () => {
  // The most RelKit records: this mode keeps what a function receives and returns.
  const files = {
    ...GROUP_FILES,
    // Its input says only what to do, for an application's own input is recorded.
    "src/services/orders/functions/quietly.function.ts": `
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const quietly = defineFunction({
  input: s.object({ step: s.string() }),
  output: s.object({}),
  dependencies: {
    functions: ["alerts.addToGroup", "alerts.removeFromGroup", "alerts.removeUser"],
    notifications: ["orders"],
  },
  handler: async ({ step }, context) => {
    const { herald } = context.notifications.orders;
    const { alerts } = context.functions;
    const change = { group: "night-shift", users: "${MEMBER}" };
    if (step === "add") await alerts.addToGroup(change);
    if (step === "refuse") await alerts.addToGroup({ ...change, group: "${MEMBER}/x" });
    if (step === "remove") await alerts.removeFromGroup(change);
    if (step === "forget") await alerts.removeUser({ userId: "${MEMBER}" });
    if (step === "cancel") {
      const { id } = await herald.send({ to: "${MEMBER}", input: { placed: "2026-12-24" } });
      await herald.cancel(id);
    }
    return {};
  },
});
`,
    "src/routes/quietly/route.ts": routes('POST: "orders.quietly"'),
    "relkit.config.ts": PUSH_CONFIG.replace(
      "  providers:",
      `  inspector: { enabled: true },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  providers:`,
    ),
  };
  const flags = ["--send-push"];

  test("a missing variable stops the server and names the entry", async () => {
    const failed = await notificationsDevServer(SQLITE, { files, env: NO_KEYS, flags }).then(
      (server) => server.stop().then(() => "It started."),
      (cause: Error) => cause.message,
    );
    expect(failed).toContain("RELKIT_PROVIDER_ENV_MISSING");
    expect(failed).toMatch(/providers\.push[\s\S]*BEACON_KEY/u);
    expect(failed).toContain("HERALD_IDENTITY_KEY");
  }, 300_000);

  describe("and the keys", () => {
    let stub: PushStub;
    let server: NotificationsServer;
    beforeAll(async () => {
      stub = startPushStub();
      server = await notificationsDevServer(SQLITE, { files, env: stub.env, flags });
    }, 300_000);
    afterAll(async () => {
      await server?.stop();
      stub?.stop();
    });

    test("a push goes through its entry, and the outbox line is not printed", async () => {
      await register(server, USER);
      await place(server, "arrived", USER);
      await eventually(
        () => stub.calls.length,
        (calls) => calls === 1,
      );
      expect(server.output()).not.toContain(LINE);
    }, 30_000);

    test("a call is one span with the notification, the entry and the outcome", async () => {
      // The adapter throws the whole request, with the address and the text.
      stub.answerWith(() => ({ throws: true }));
      await place(server, "arrived", USER);
      await eventually(
        () => stub.calls.length,
        (calls) => calls === 1,
      );
      const text = await recordedWith(
        server,
        "relkit.notification.deliver",
        '"relkit.notification.connection":"default"',
        '"relkit.notification.outcome":"accepted"',
        '"relkit.notification.outcome":"retry"',
      );
      expect(text).not.toContain(TOKEN);
      const spans = text.match(/[^\n]*relkit\.notification\.deliver[^\n]*/gu)?.join("\n") ?? "";
      expect(spans).toContain('"relkit.notification.id":"orders.arrived"');
      expect(text).not.toContain("Request failed");
    }, 60_000);

    test("a change of a group, a cancellation, a removal and a proof name no one", async () => {
      await server.request(MEMBER, "POST", "/devices", {
        installationId: crypto.randomUUID(),
        adapter: "beacon",
        platform: "web",
        address: { kind: "token", token: MEMBER_TOKEN },
      });
      stub.answerWith((call) =>
        call.message === undefined
          ? { status: "refused", scope: "message", reason: `No: ${JSON.stringify(call)}` }
          : { status: "accepted", id: "provider-message" },
      );
      const step = (name: string) =>
        server.request("ada", "POST", "/quietly", { step: name }).then(({ status }) => status);
      expect(await step("add")).toBe(200);
      expect(await step("refuse")).not.toBe(200);
      expect(await step("cancel")).toBe(200);
      expect(await step("remove")).toBe(200);
      expect(await step("forget")).toBe(200);
      const proof = await server.request(MEMBER, "POST", "/push/identity", { adapter: "herald" });
      expect(proof.body).toMatchObject({ token: `proof-of-${MEMBER}` });
      await eventually(groupsClient(server, "sqlite").waiting, (count) => count === 0);

      const text = await recordedWith(
        server,
        "RELKIT_NOTIFICATION_SYNC_FAILED: A join of the group night-shift",
        "RELKIT_NOTIFICATION_SYNC_FAILED: A forget did not reach",
        '"relkit.notification.call":"join"',
        '"relkit.notification.call":"forget"',
        "relkit.notification.cancel",
        "alerts.getPushIdentity",
      );
      for (const word of [MEMBER, MEMBER_TOKEN, "proof-of-", IDENTITY_KEY])
        expect(text).not.toContain(word);
    }, 60_000);

    test("an idle worker leaves nothing in the log", async () => {
      const completed = async () =>
        (await recordedWith(server)).match(/"operation":"database\.findMany"/gu)?.length ?? 0;
      await Bun.sleep(500);
      const before = await completed();
      // The control: the statements of requests are logged.
      expect(before).toBeGreaterThan(0);
      await Bun.sleep(2_500);
      expect(await completed()).toBe(before);
    }, 30_000);
  });
});
