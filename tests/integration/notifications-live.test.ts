/**
 * The live inbox of the notifications service (Labs, design D9), in a built server and under
 * `relkit dev`: an event leaves after the commit of the handler that sent and not after a rollback,
 * while the application's own channel sends at once, and only the user of an inbox may follow it. It
 * needs Redis, in Docker with RELKIT_TEST_DOCKER=1 or at REDIS_URL, and is skipped without either.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { startRedis } from "../fixtures/services/containers.ts";
import { DIALECTS } from "./imported-service-dialects.ts";
import { PUSH_CONFIG } from "./notifications-push-adapters.ts";
import { routes } from "./notifications-server-app.ts";
import {
  notificationsDevServer,
  notificationsServer,
  type NotificationsServer,
  type Subscriber,
} from "./notifications-server-fixture.ts";
import { proxyOf } from "./redis-proxy.ts";

const external = process.env.REDIS_URL;
const enabled = process.env.RELKIT_TEST_DOCKER === "1" || external !== undefined;
const [sqlite] = DIALECTS;

const FILES = {
  "relkit.config.ts": PUSH_CONFIG.replace(
    "\n\nexport",
    '\nimport { redis } from "@relkit/redis";\n\nexport',
  ).replace("  providers:", "  cache: { default: redis() },\n  providers:"),
  "src/services/alerts/service.ts": `import { defineNotificationsService } from "relkit/notifications";

export const alerts = defineNotificationsService();
`,
  "src/services/orders/channels/packing.channel.ts": `import { defineChannel } from "relkit/realtime";
import { s } from "relkit/schema";

export const packing = defineChannel({
  params: s.object({ orderId: s.string() }),
  events: { packed: s.object({}) },
  client: { public: true },
});
`,
  "src/services/orders/functions/pack-order.function.ts": `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

/** Sends the notification first and then its own event, and stays open after both. */
export const packOrder = defineFunction({
  input: s.object({ to: s.string(), orderId: s.string(), fail: s.boolean() }),
  output: s.object({}),
  dependencies: { notifications: ["orders.orderShipped"], channels: ["orders.packing"] },
  handler: async ({ to, orderId, fail }, context) => {
    const input = { orderId, carrier: "Falcon Freight" };
    await context.notifications.orders.orderShipped.send({ to, input });
    await context.channels.orders.packing.trigger({ orderId }, "packed", {});
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    if (fail) throw new Error("The label printer is offline.");
    return {};
  },
});
`,
  "src/services/orders/functions/watch-packing.function.ts": `import { defineFunction, streamOf } from "relkit/functions";
import { s } from "relkit/schema";

/** Has no end of its own, as a feed has none. */
export const watchPacking = defineFunction({
  input: s.object({}),
  output: streamOf(s.object({ beat: s.number() })),
  handler: async function* () {
    for (let beat = 0; ; beat += 1) {
      yield { beat };
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  },
});
`,
  "src/routes/watch/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "orders.watchPacking", stream: { format: "sse" } },
});
`,
  "src/routes/pack/route.ts": routes('POST: "orders.packOrder"'),
};

/** Waits until a subscriber has a number of events. */
async function received({ events }: Subscriber, count: number) {
  for (let attempt = 0; attempt < 200 && events.length < count; attempt += 1) await Bun.sleep(25);
  return events;
}

describe.if(enabled)("the live inbox", () => {
  const redis =
    external === undefined && enabled ? startRedis() : { url: external ?? "", stop: () => {} };
  afterAll(() => redis.stop());

  describe.each([
    ["a built server", notificationsServer],
    ["relkit dev", notificationsDevServer],
  ])("%s", (_name, start) => {
    let server: NotificationsServer;
    const open: Subscriber[] = [];
    beforeAll(async () => {
      server = await start(sqlite!, { files: FILES, env: { REDIS_URL: redis.url } });
    }, 300_000);
    afterAll(async () => {
      for (const subscriber of open) subscriber.close();
      await server?.stop();
    });

    const run = crypto.randomUUID().slice(0, 8);
    /** Follows a user's inbox and the packing of an order of theirs. */
    const follow = async (user: string) => {
      const inbox = await server.subscribe(user, "alerts.inbox", { userId: user });
      const packing = await server.subscribe(user, "orders.packing", { orderId: user });
      open.push(inbox, packing);
      return { inbox, packing };
    };
    const rowsOf = (user: string) =>
      server.query(`select id from alerts_items where user_id = '${user}'`);

    test("an event leaves after the commit, and the application's own at once", async () => {
      const user = `ada-${run}`;
      const { inbox, packing } = await follow(user);
      let answered = false;
      const answer = server
        .request("ada", "POST", "/pack", { to: user, orderId: user, fail: false })
        .finally(() => {
          answered = true;
        });
      expect(await received(packing, 1)).toMatchObject([{ event: "packed" }]);
      expect({ answered, inbox: inbox.events.length }).toEqual({ answered: false, inbox: 0 });

      expect((await answer).status).toBe(200);
      const [row] = await rowsOf(user);
      expect(await received(inbox, 1)).toMatchObject([
        {
          event: "created",
          payload: {
            id: row!["id"],
            notification: "orders.orderShipped",
            title: "Your order is on its way",
            body: `Order ${user} left with Falcon Freight.`,
            url: null,
          },
        },
      ]);
    }, 30_000);

    test("a rollback sends nothing, and the application's own event has left", async () => {
      const user = `bo-${run}`;
      const { inbox, packing } = await follow(user);
      const body = { to: user, orderId: user, fail: true };
      expect((await server.request("ada", "POST", "/pack", body)).status).toBe(500);
      expect(await received(packing, 1)).toHaveLength(1);
      expect(await rowsOf(user)).toEqual([]);

      // The next event is the first to arrive, so nothing of the failed send is on its way.
      const sent = { to: user, orderId: "ord_after" };
      expect((await server.request("ada", "POST", "/ship", sent)).status).toBe(200);
      expect(await received(inbox, 1)).toMatchObject([
        { payload: { body: "Order ord_after left with Falcon Freight." } },
      ]);
    }, 30_000);

    test("a change in one page tells the user's other pages", async () => {
      const user = `cy-${run}`;
      const { inbox } = await follow(user);
      await server.request("ada", "POST", "/ship", { to: user, orderId: "ord_1" });
      await received(inbox, 1);
      expect((await server.request(user, "POST", "/seen", {})).status).toBe(200);
      // Nothing is left to mark, so nothing is sent.
      expect((await server.request(user, "POST", "/seen", {})).status).toBe(200);
      await server.request("ada", "POST", "/ship", { to: user, orderId: "ord_2" });
      const events = await received(inbox, 3);
      expect(events.map((event) => event.event)).toEqual(["created", "updated", "created"]);
    }, 30_000);

    test("a user follows their own inbox alone, and a visitor none", async () => {
      const summary = await server.request(`di-${run}`, "GET", "/summary");
      expect(summary.body).toMatchObject({ channel: "alerts.inbox", userId: `di-${run}` });
      const params = { userId: `di-${run}` };
      // The answer of a channel that does not exist, which tells a stranger nothing.
      const refused = { code: "NOT_FOUND" };
      await expect(server.subscribe("eve", "alerts.inbox", params)).rejects.toMatchObject(refused);
      await expect(server.subscribe(null, "alerts.inbox", params)).rejects.toMatchObject(refused);
    }, 30_000);

    test("the server stops at once while a browser follows an inbox and reads a stream", async () => {
      await follow(`flo-${run}`);
      const { body, status } = await fetch(`${server.origin}/watch`);
      expect(status).toBe(200);
      const reader = body!.getReader();
      expect(new TextDecoder().decode((await reader.read()).value)).toContain("relkit-item");
      const ended = (async () => {
        while (!(await reader.read()).done);
      })().catch(() => undefined);

      const asked = performance.now();
      await server.stop();
      await ended;
      expect(performance.now() - asked).toBeLessThan(5_000);
    }, 100_000);
  });

  test("a send is stored and answered while Redis cannot be reached", async () => {
    const proxy = proxyOf(redis.url);
    const server = await notificationsServer(sqlite!, {
      files: FILES,
      env: { REDIS_URL: proxy.url },
    });
    try {
      const ship = (orderId: string) =>
        server.request("ada", "POST", "/ship", { to: "unreached-user", orderId });
      expect((await ship("ord_1")).status).toBe(200);
      proxy.cut();
      const answer = await ship("ord_2");
      expect(answer.status, JSON.stringify(answer.body)).toBe(200);
      expect(await server.query("select id from alerts_items")).toHaveLength(2);
      expect(server.output()).toContain("RELKIT_DB_HELD_SEND_FAILED");
      expect(server.output()).not.toMatch(/unreached-user|Falcon Freight|on its way/u);
    } finally {
      proxy.cut();
      await server.stop();
    }
  }, 120_000);

  test("500 users are told at once, and a Redis that stops answering holds one response for a moment", async () => {
    const proxy = proxyOf(redis.url);
    const server = await notificationsServer(sqlite!, {
      files: FILES,
      env: { REDIS_URL: proxy.url },
    });
    const records = () =>
      server
        .output()
        .split("\n")
        .filter((line) => /to alerts\.inbox (?:was|failed)/u.test(line));
    /** Sends to 500 users and returns how long the answer took. */
    const shipAll = async (orderId: string) => {
      const to = Array.from({ length: 500 }, (_, index) => `silent-user-${index}`);
      const started = performance.now();
      const answer = await server.request("ada", "POST", "/ship", { to, orderId });
      expect(answer.status, JSON.stringify(answer.body)).toBe(200);
      return performance.now() - started;
    };
    try {
      const last = await server.subscribe("silent-user-499", "alerts.inbox", {
        userId: "silent-user-499",
      });
      const healthy = await shipAll("ord_1");
      expect(await received(last, 1)).toHaveLength(1);
      last.close();
      expect(records()).toEqual([expect.stringContaining("was sent")]);

      proxy.hang();
      // Both store 500 rows; the time limit of the events is all that this one adds.
      expect((await shipAll("ord_2")) - healthy).toBeLessThan(4_000);
      expect(await server.query("select id from alerts_items")).toHaveLength(1_000);
      expect(records().slice(1)).toEqual([
        expect.stringContaining("was failed"),
        expect.stringContaining("RELKIT_DB_HELD_SEND_FAILED"),
      ]);
      expect(server.output()).not.toMatch(/silent-user|Falcon Freight|on its way/u);
    } finally {
      proxy.cut();
      await server.stop();
    }
  }, 120_000);
});
