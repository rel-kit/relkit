/**
 * `outbox(database)` of `@relkit/postgres` on a `relkit/database` service: the event is written in
 * the invocation's transaction, so a consumer sees it only after the commit, and a rollback leaves
 * no outbox or delivery row and no order.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { defineDatabase, defineEntity } from "relkit/database";
import { activateDatabaseService, runDatabaseInvocation } from "relkit/database/server";
import { defineEvent } from "relkit/events";
import { s as z } from "relkit/schema";
import { outbox } from "../src/index.js";
import { createPostgresEventProvider } from "../src/runtime/index.js";
import { acquirePostgres, postgresAvailable } from "./postgres-harness.js";

const Order = defineEntity("Order", (t) => ({ id: t.id(), number: t.string().unique() }));
const service = defineDatabase({ entities: { orders: Order } });
const orderPlaced = defineEvent({ id: "orders.placed", input: z.object({ orderId: z.string() }) });

describe.skipIf(!postgresAvailable)("outbox(database)", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  test("writes in the invocation's transaction; a rollback leaves no event", async () => {
    const database = (await acquirePostgres())!;
    cleanups.push(database.close);
    const events = createPostgresEventProvider({
      url: database.url,
      profile: "default",
      consumers: false,
      maxConnections: 2,
    });
    cleanups.push(events.close);
    const received: string[] = [];
    await events.registerTrigger({
      id: "ship",
      eventId: "orders.placed",
      eventVersion: 1,
      delivery: "durable",
      invoke: async (envelope) =>
        void received.push((envelope.payload as { orderId: string }).orderId),
    });
    const active = await activateDatabaseService(service, {
      connection: { entry: "default", adapterId: "postgres", url: database.url },
      postgresDriver: () => import("../src/database/index.js"),
    });
    cleanups.push(active.close);
    await active.createSchema();
    const services = new Map([["main", active]]) as never;
    type Context = typeof active.context;
    await runDatabaseInvocation(services, {}, async (invocation) => {
      const context = invocation.database("main") as Context;
      await context.orders.insert({ data: { number: "A1" } });
      await outbox(context).publish(orderPlaced, { orderId: "committed" });
      expect(await events.deliverDue()).toBe(0);
    });
    await expect(
      runDatabaseInvocation(services, {}, async (invocation) => {
        const context = invocation.database("main") as Context;
        await context.orders.insert({ data: { number: "B1" } });
        await outbox(context).publish(orderPlaced, { orderId: "rolled-back" });
        throw new Error("declined");
      }),
    ).rejects.toThrow("declined");
    while ((await events.deliverDue()) > 0);
    expect(received).toEqual(["committed"]);
    expect(await database.query("select count(*)::int as n from relkit_event_outbox")).toEqual([
      { n: 1 },
    ]);
    expect(await database.query("select number from orders")).toEqual([{ number: "A1" }]);
    await expect(
      outbox(active.context).publish(orderPlaced, { orderId: 1 } as never),
    ).rejects.toThrow(TypeError);
    expect(() => outbox({} as never)).toThrow(TypeError);
  }, 120_000);
});
