/**
 * `useNotifications` in a React tree against a built server, over the browser's own transports: the
 * inbox's channel tells the page of a row, of a mark in another page and of what it missed while it
 * was disconnected. It needs Redis, in Docker with RELKIT_TEST_DOCKER=1 or at REDIS_URL, and is
 * skipped without either.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import type * as Browser from "../../packages/client/tests/react/browser-fixture.ts";
import type * as Hooks from "../../packages/client/tests/react/hook-fixture.ts";
import type { InboxRoutes } from "../../packages/client/tests/react/inbox-fixture.ts";
import type * as Client from "../../packages/client/src/react/index.ts";
import { startRedis } from "../fixtures/services/containers.ts";
import { DIALECTS } from "./imported-service-dialects.ts";
import { LIVE_CONFIG } from "./notifications-live-config.ts";
import { routes } from "./notifications-server-app.ts";
import { notificationsServer, type NotificationsServer } from "./notifications-server-fixture.ts";
import { browserNetwork, type BrowserNetwork } from "./browser-network.ts";

const external = process.env.REDIS_URL;
const enabled = process.env.RELKIT_TEST_DOCKER === "1" || external !== undefined;
const [sqlite] = DIALECTS;

const FILES = {
  ...LIVE_CONFIG,
  "src/routes/inbox/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "alerts.listInbox", client: { operation: "query" } },
});
`,
  "src/routes/archive/route.ts": routes('POST: "alerts.archive"'),
};

/** Waits until an expectation holds, at most ten seconds. */
async function until(holds: () => void): Promise<void> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    try {
      return holds();
    } catch (failure) {
      if (Date.now() > deadline) throw failure;
    }
    await Bun.sleep(20);
  }
}

describe.if(enabled)("the inbox in a browser", () => {
  const redis =
    external === undefined && enabled ? startRedis() : { url: external ?? "", stop: () => {} };
  const run = crypto.randomUUID().slice(0, 8);
  let server: NotificationsServer;
  let network: BrowserNetwork;
  let browser: typeof Browser;
  let hooks: typeof Hooks;
  let client: typeof Client;
  let alerts: InboxRoutes;
  let opened: { readonly unmount: () => Promise<void> } | undefined;

  beforeAll(async () => {
    server = await notificationsServer(sqlite!, { files: FILES, env: { REDIS_URL: redis.url } });
    // From here on the process has the globals of a page, so nothing but the client may load.
    browser = await import("../../packages/client/tests/react/browser-fixture.ts");
    hooks = await import("../../packages/client/tests/react/hook-fixture.ts");
    client = await import("../../packages/client/src/react/index.ts");
    const { api } = await import("../../packages/client/src/api.ts");
    alerts = (api as unknown as { readonly alerts: InboxRoutes }).alerts;
    network = browserNetwork(server.origin);
    // React works on its own here, for a real server decides when something changes.
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
  }, 300_000);
  afterEach(async () => {
    await opened?.unmount();
    opened = undefined;
    network.reconnect();
  });
  afterAll(async () => {
    network?.restore();
    browser?.leaveBrowser();
    await server?.stop();
    redis.stop();
  });

  const ship = (to: string, orderId: string) =>
    server.request("ada", "POST", "/ship", { to, orderId });

  /** Waits for the read that follows once the channel has caught up; events count from there. */
  const connected = (reads: number) =>
    until(() => expect(network.requests("/inbox")).toBeGreaterThanOrEqual(reads));

  /** Opens the inbox as a user and waits until its channel tells of new rows. */
  async function open(user: string, transport: "websocket" | "http-stream") {
    network.signIn(user);
    const arrived: string[] = [];
    const page = await hooks.renderHook(
      () => ({
        inbox: client.useNotifications(alerts, { onCreated: ({ id }) => arrived.push(id) }),
        realtime: client.useRealtime(),
      }),
      {},
      { baseUrl: server.origin, transport, identityKey: user },
    );
    opened = page;
    await connected(2);
    return { page, arrived, inbox: () => page.current().inbox };
  }

  test.each(["websocket", "http-stream"] as const)(
    "shows a new row and another page's mark over %s",
    async (transport) => {
      const user = `ada-${transport}-${run}`;
      const { arrived, inbox } = await open(user, transport);
      expect((await ship(user, "ord_1")).status).toBe(200);
      await until(() => expect(inbox()).toMatchObject({ unseen: 1, unread: 1 }));
      await until(() => expect(inbox().items).toHaveLength(1));
      expect(inbox().items[0]).toMatchObject({
        notification: "orders.orderShipped",
        body: "Order ord_1 left with Falcon Freight.",
      });
      await until(() => expect(arrived).toEqual([inbox().items[0]!.id]));

      await server.request(user, "POST", "/read", { all: true });
      await until(() => expect(inbox()).toMatchObject({ unseen: 0, unread: 0 }));
      expect(inbox().items[0]!.readAt).not.toBeNull();
    },
    60_000,
  );

  test("keeps its own mark, and reads what came while it was disconnected", async () => {
    const user = `bo-${run}`;
    const { page, inbox } = await open(user, "websocket");
    await ship(user, "ord_1");
    await until(() => expect(inbox().items).toHaveLength(1));
    await inbox().markRead(inbox().items[0]!.id);
    await until(() => expect(inbox().unread).toBe(0));
    expect(inbox().error).toBeNull();
    const stored = await server.request<{ unread: number }>(user, "GET", "/summary");
    expect(stored.body.unread).toBe(0);

    network.disconnect();
    await until(() => expect(page.current().realtime.status).not.toBe("connected"));
    await ship(user, "ord_2");
    network.reconnect();
    await until(() => expect(inbox().items).toHaveLength(2));
    expect(new Set(inbox().items.map(({ id }) => id)).size).toBe(2);
    await until(() => expect(inbox().unread).toBe(1));
  }, 60_000);

  test("follows the next user after a change of user", async () => {
    const [first, second] = [`cy-${run}`, `di-${run}`];
    const { page, arrived, inbox } = await open(first, "websocket");
    await ship(first, "ord_1");
    await until(() => expect(inbox().items).toHaveLength(1));
    network.signIn(second);
    const before = page.renders.length;
    await page.render({}, { identityKey: second });
    // One read more: the page knows the user before it has their session.
    await connected(3);
    await ship(first, "ord_2");
    await ship(second, "ord_3");
    await until(() => expect(inbox().items).toHaveLength(1));
    expect(inbox().items[0]!.body).toContain("ord_3");
    const shown = page.renders.slice(before).flatMap((render) => render.inbox.items);
    expect(shown.every(({ body }) => body?.includes("ord_3"))).toBe(true);
    await until(() => expect(arrived).toHaveLength(2));
  }, 60_000);
});
