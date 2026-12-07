/**
 * A durable event published in an invocation of a `relkit/database` service on the same Postgres
 * entry is written through the invocation's MikroORM transaction: a consumer finds it only after
 * the commit, a rollback leaves no outbox or delivery row, and a publish before the first write and
 * in a handler that writes nothing commits with the handler. The steps mirror the server's
 * `publishInTransaction`: `prepare`, a session write, then `afterCommit` once committed.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { defineDatabase, defineEntity } from "relkit/database";
import {
  activateDatabaseService,
  runDatabaseInvocation,
  type DatabaseInvocation,
} from "relkit/database/server";
import { createPostgresEventProvider, type PostgresEventProvider } from "../src/runtime/index.js";
import { acquirePostgres, postgresAvailable } from "./postgres-harness.js";

const Order = defineEntity("Order", (t) => ({ id: t.id(), number: t.string().unique() }));
const service = defineDatabase({ entities: { orders: Order } });
const context = {
  operation: "publish" as const,
  eventId: "orders.placed",
  version: 1,
  signal: new AbortController().signal,
};

/** Publishes through the invocation's transaction, as the generated server does. */
async function publish(
  invocation: DatabaseInvocation,
  events: PostgresEventProvider,
  orderId: string,
) {
  const { envelope, statement } = events.prepare({ orderId }, {}, context as never);
  await invocation
    .session("main")
    .port.write((em) => em.execute(statement.text, [...statement.parameters], "run"));
  invocation.hold({
    kind: "publish",
    id: envelope.instanceId,
    target: "orders.placed",
    send: async () => events.afterCommit(envelope),
  });
}

describe.skipIf(!postgresAvailable)("events through the invocation's transaction", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  test("consumers see an event only after the commit, and a rollback removes it", async () => {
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
    await runDatabaseInvocation(services, {}, async (invocation) => {
      await publish(invocation, events, "before-first-write");
      await (invocation.database("main") as typeof active.context).orders.insert({
        data: { number: "A1" },
      });
      // Not committed yet: the consumer's lease finds nothing.
      expect(await events.deliverDue()).toBe(0);
    });
    while ((await events.deliverDue()) > 0);
    await runDatabaseInvocation(services, {}, async (invocation) =>
      publish(invocation, events, "no-writes"),
    );
    await expect(
      runDatabaseInvocation(services, {}, async (invocation) => {
        await publish(invocation, events, "rolled-back");
        throw new Error("declined");
      }),
    ).rejects.toThrow("declined");
    while ((await events.deliverDue()) > 0);
    expect(received.sort()).toEqual(["before-first-write", "no-writes"]);
    const outbox = await database.query("select count(*)::int as n from relkit_event_outbox");
    expect(outbox).toEqual([{ n: 2 }]);
  });
});
