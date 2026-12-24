/**
 * `context.notifications.<service>.<word>.send` in a built server (Labs, design D6), on SQLite and,
 * with `RELKIT_TEST_POSTGRES_URL` and `RELKIT_TEST_MYSQL_URL`, on Postgres and MySQL: a send commits and rolls back with its caller, a
 * repeated key stores one row even when two requests carry it at once, and a list of users is stored
 * whole. On Postgres it is also sent from a task, whose failure does not take it back.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { DIALECTS, MYSQL } from "./imported-service-dialects.ts";
import { routes } from "./notifications-server-app.ts";
import { notificationsServer, type NotificationsServer } from "./notifications-server-fixture.ts";

interface Receipt {
  readonly id: string;
  readonly duplicate: boolean;
  readonly channels: { readonly inbox: string; readonly push: string };
}
interface Shipped {
  readonly receipts: readonly Receipt[];
}

const notification = (name: string, options: string) => `
import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

export const ${name} = defineNotification({
  input: s.object({}),
  content: () => ({ title: "Text" }),
  channels: { push: true },
  ${options}
});
`;
const FILES = {
  "src/services/orders/notifications/delay.notification.ts": notification("delay", ""),
  "src/services/orders/notifications/offer.notification.ts": notification(
    "offer",
    'preference: "optIn",',
  ),
  "src/services/orders/functions/send-each.function.ts": `
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

/** Sends one notification of each preference to a user. */
export const sendEach = defineFunction({
  input: s.object({ to: s.string() }),
  output: s.object({ delay: s.unknown(), offer: s.unknown(), shipped: s.unknown() }),
  dependencies: { notifications: ["orders"] },
  handler: async ({ to }, context) => {
    const { delay, offer, orderShipped } = context.notifications.orders;
    return {
      delay: (await delay.send({ to, input: {} })).channels,
      offer: (await offer.send({ to, input: {} })).channels,
      shipped: (await orderShipped.send({ to, input: { orderId: "1", carrier: "DHL" } })).channels,
    };
  },
});
`,
  "src/routes/each/route.ts": routes('POST: "orders.sendEach"'),
  // Its middleware sends before the function runs, which then fails when it is told to.
  "src/routes/visits/ship/middleware.ts": `import { defineMiddleware } from "relkit/routes";

export const middleware = defineMiddleware("/visits/ship", {
  dependencies: { notifications: ["notifications.welcome"] },
  handler: async (_context, next, relkit) => {
    const input = { name: "Visitor" };
    await relkit.notifications.notifications.welcome.send({ to: "ship-visitor", input });
    await next();
  },
});
`,
  "src/routes/visits/ship/route.ts": routes('POST: "orders.shipOrder"'),
  "src/routes/broken-hook/route.ts": `import { defineRoute } from "relkit/routes";

export const POST = defineRoute({
  dependencies: { notifications: ["notifications.welcome"] },
  handler: async (_request, relkit) => {
    const { welcome } = relkit.notifications.notifications;
    await welcome.send({ to: "broken-hook-user", input: { name: "Raw" } });
    throw new Error("The hook failed after its send.");
  },
});
`,
};
const TASK = {
  "src/services/orders/tasks/remind.task.ts": `
import { defineTask } from "relkit/tasks";
import { s } from "relkit/schema";

/** Sends, then fails. */
export const remind = defineTask({
  version: "1",
  execution: "durable",
  input: s.object({ to: s.string() }),
  output: s.object({}),
  retry: { maxAttempts: 1 },
  dependencies: { notifications: ["orders.orderShipped"] },
  handler: async ({ to }, context) => {
    const input = { orderId: "ord_task", carrier: "Falcon Freight" };
    await context.notifications.orders.orderShipped.send({ to, input });
    throw new Error("The task failed after its send.");
  },
});
`,
  "src/services/orders/functions/remind-later.function.ts": `
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const remindLater = defineFunction({
  input: s.object({ to: s.string() }),
  output: s.object({}),
  dependencies: { tasks: ["orders.remind"] },
  handler: async ({ to }, context) => {
    await context.tasks.orders.remind.trigger({ to });
    return {};
  },
});
`,
  "src/routes/remind/route.ts": routes('POST: "orders.remindLater"'),
};

for (const dialect of [...DIALECTS, ...MYSQL]) {
  describe(dialect.name, () => {
    let server: NotificationsServer;
    beforeAll(async () => {
      const files = dialect.name === "postgres" ? { ...FILES, ...TASK } : FILES;
      server = await notificationsServer(dialect, { files });
    }, 300_000);
    afterAll(() => server?.stop());

    const ship = (body: object) => server.request<Shipped>("ada", "POST", "/ship", body);
    const rowsOf = (userId: string) =>
      server.query(`select title, body from alerts_items where user_id = '${userId}'`);
    /** Waits for the row a handler outside the request stores. */
    const arrived = async (userId: string) => {
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const rows = await rowsOf(userId);
        if (rows.length > 0) return rows;
        await Bun.sleep(100);
      }
      return [];
    };

    test("one user gives one receipt and one row", async () => {
      const { status, body } = await ship({ to: "one", orderId: "ord_1" });
      expect(status, JSON.stringify(body)).toBe(200);
      expect(body.receipts).toEqual([
        {
          id: expect.any(String),
          duplicate: false,
          channels: { inbox: "stored", push: "noDevice" },
        },
      ]);
      expect(await rowsOf("one")).toEqual([
        { title: "Your order is on its way", body: "Order ord_1 left with Falcon Freight." },
      ]);
    });

    test("without the live channel the application has none, and needs no cache", async () => {
      const summary = await server.request("ada", "GET", "/summary");
      expect(summary).toMatchObject({ status: 200, body: { channel: null } });
      const graph = await Bun.file(`${server.root}/.relkit/build/application.graph.json`).json();
      const kinds = (graph as { nodes: readonly { kind: string }[] }).nodes.map(({ kind }) => kind);
      expect(kinds).toContain("function");
      expect(kinds).not.toContain("channel");
    });

    test("a send goes with its caller's rollback", async () => {
      const { status } = await ship({ to: "rolled-back", orderId: "ord_1", fail: true });
      expect(status).toBe(500);
      expect(await rowsOf("rolled-back")).toEqual([]);
    });

    test("a repeated key gives the first receipt and stores nothing", async () => {
      const send = (orderId: string) =>
        ship({ to: "repeated", orderId, idempotencyKey: "shipped" });
      const [first] = (await send("ord_1")).body.receipts;
      const [second] = (await send("ord_2")).body.receipts;
      expect(first).toMatchObject({ duplicate: false });
      expect(second).toEqual({ ...first!, duplicate: true });
      expect(await rowsOf("repeated")).toHaveLength(1);
    });

    test("a key belongs to one user", async () => {
      const key = { orderId: "ord_1", idempotencyKey: "same" };
      const [first] = (await ship({ to: "key-a", ...key })).body.receipts;
      const [second] = (await ship({ to: "key-b", ...key })).body.receipts;
      expect(second).toMatchObject({ duplicate: false });
      expect(second!.id).not.toBe(first!.id);
      // A list tells who had it already.
      const both = await ship({ to: ["key-c", "key-a"], ...key });
      expect(both.body.receipts.map((receipt) => receipt.duplicate)).toEqual([false, true]);
    });

    test("users and keys that differ in case, accents or a last space are others", async () => {
      const key = { orderId: "ord_1", idempotencyKey: "order-a" };
      const users = ["Exact", "exact", "éxact", "exact "];
      const { body } = await ship({ to: users, ...key });
      expect(body.receipts.map(({ duplicate }) => duplicate)).toEqual([false, false, false, false]);
      for (const idempotencyKey of ["order-A", "order-á", "order-a "]) {
        const [receipt] = (await ship({ to: "exact", ...key, idempotencyKey })).body.receipts;
        expect(receipt, idempotencyKey).toMatchObject({ duplicate: false });
      }
      // The inbox of one user holds none of the others' notifications.
      const summary = (user: string) =>
        server.request<{ unread: number }>(user, "GET", "/summary").then(({ body }) => body.unread);
      expect([await summary("Exact"), await summary("exact")]).toEqual([1, 4]);
    });

    test("a key a rolled-back send used is free", async () => {
      const key = { to: "retried", orderId: "ord_1", idempotencyKey: "retry" };
      expect((await ship({ ...key, fail: true })).status).toBe(500);
      expect((await ship(key)).body.receipts).toMatchObject([{ duplicate: false }]);
    });

    test("requests that carry one key at once store one row for each user", async () => {
      const users = ["race-a", "race-b", "race-c"];
      const answers = await Promise.all(
        Array.from({ length: 8 }, (_, index) =>
          ship({
            // Each request names the users in an order of its own.
            to: index % 2 === 0 ? users : [...users].reverse(),
            orderId: `ord_${index}`,
            idempotencyKey: "race",
          }),
        ),
      );
      expect(answers.map(({ status }) => status)).toEqual(Array(8).fill(200));
      for (const [position, user] of users.entries()) {
        const receipts = answers.map(
          ({ body }, index) => body.receipts[index % 2 === 0 ? position : 2 - position]!,
        );
        expect(new Set(receipts.map(({ id }) => id)).size).toBe(1);
        expect(receipts.filter(({ duplicate }) => !duplicate)).toHaveLength(1);
        expect(await rowsOf(user)).toHaveLength(1);
      }
    }, 60_000);

    test("a list of 500 is stored whole, and one of 501 not at all", async () => {
      const users = (prefix: string, count: number) =>
        Array.from({ length: count }, (_, index) => `${prefix}-${index}`);
      const stored = await ship({ to: users("full", 500), orderId: "ord_1" });
      expect(stored.body.receipts).toHaveLength(500);
      expect((await ship({ to: users("over", 501), orderId: "ord_1" })).status).toBe(500);
      const count = async (prefix: string) =>
        Number(
          (
            await server.query(
              `select count(*) as n from alerts_items where user_id like '${prefix}-%'`,
            )
          )[0]!["n"],
        );
      expect([await count("full"), await count("over")]).toEqual([500, 0]);
    }, 30_000);

    test("a user listed twice is told once", async () => {
      const { body } = await ship({ to: ["twice", "other", "twice"], orderId: "ord_1" });
      expect(body.receipts).toHaveLength(2);
      expect(await rowsOf("twice")).toHaveLength(1);
    });

    test("a user's choices decide, except for a required notification", async () => {
      const send = async () =>
        (await server.request("chooser", "POST", "/each", { to: "chooser" })).body;
      const required = { inbox: "stored", push: "noDevice" };
      expect(await send()).toEqual({
        delay: { inbox: "stored", push: "noDevice" },
        offer: { inbox: "stored", push: "off" },
        shipped: required,
      });
      for (const [notification, channel, enabled] of [
        ["orders.delay", "inbox", false],
        ["orders.delay", "push", false],
        ["orders.offer", "push", true],
      ] as const) {
        const choice = { notification, channel, enabled };
        const chosen = await server.request("chooser", "POST", "/preference", choice);
        expect(chosen.status, JSON.stringify(chosen.body)).toBe(200);
      }
      expect(await send()).toEqual({
        delay: { inbox: "off", push: "off" },
        offer: { inbox: "stored", push: "noDevice" },
        shipped: required,
      });
    });

    test("an event function, middleware and a raw route send", async () => {
      expect((await server.request(null, "POST", "/leave", { orderId: "ord_event" })).status).toBe(
        200,
      );
      expect(await arrived("event-user")).toMatchObject([
        { body: "Order ord_event left with Falcon Freight." },
      ]);
      const visit = await server.request(null, "POST", "/visits", { name: "Ada" });
      expect(visit.status, JSON.stringify(visit.body)).toBe(200);
      expect(await rowsOf("middleware-user")).toMatchObject([{ title: "Welcome, Visitor" }]);
      expect((await server.request(null, "POST", "/hook", {})).status).toBe(200);
      expect(await rowsOf("raw-user")).toMatchObject([{ title: "Welcome, Raw" }]);
    }, 30_000);

    test("a send of middleware or a raw route commits on its own", async () => {
      const failed = { to: "visit-user", orderId: "ord_1", fail: true };
      expect((await server.request(null, "POST", "/visits/ship", failed)).status).toBe(500);
      // The function's own send went with its rollback.
      expect(await rowsOf("visit-user")).toEqual([]);
      expect(await rowsOf("ship-visitor")).toHaveLength(1);

      expect((await server.request(null, "POST", "/broken-hook", {})).status).toBe(500);
      expect(await rowsOf("broken-hook-user")).toHaveLength(1);
    }, 30_000);

    test("a route names markRead, which takes IDs or all", async () => {
      const read = (body: object) => server.request("reader", "POST", "/read", body);
      const [receipt] = (await ship({ to: "reader", orderId: "ord_1" })).body.receipts;
      await ship({ to: "reader", orderId: "ord_2" });
      expect((await read({})).status).toBe(422);
      expect((await read({ ids: [receipt!.id], all: true })).status).toBe(422);
      expect(await read({ ids: [receipt!.id] })).toEqual({ status: 200, body: { changed: 1 } });
      expect(await read({ all: true })).toEqual({ status: 200, body: { changed: 1 } });
    }, 30_000);

    test.if(dialect.name === "postgres")(
      "a task's send commits on its own, and the task's failure does not take it back",
      async () => {
        const { status, body } = await server.request(null, "POST", "/remind", { to: "task-user" });
        expect(status, JSON.stringify(body)).toBe(200);
        expect(await arrived("task-user")).toMatchObject([
          { body: "Order ord_task left with Falcon Freight." },
        ]);
      },
      30_000,
    );
  });
}
