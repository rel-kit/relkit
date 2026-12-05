/**
 * Publishes and triggers held by an invocation: nothing is sent before the commit or after a
 * rollback, a publish before the first write and one in a handler that writes nothing are sent
 * after the commit, at most once, and a send that fails after the commit is reported with its id.
 * The provider here stands for any target that is not the invocation's Postgres entry: Inngest,
 * Trigger.dev, Redis events, another entry or a SQLite application.
 */
import { afterEach, beforeEach, expect, test } from "vitest";
import { runDatabaseInvocation } from "../../src/database/database-invocation.js";
import { uuidv7 } from "../../src/database/held-sends.js";
import type { Database } from "../../src/database/index.js";
import { database, openMemory } from "./fixtures.js";

type Db = Database<typeof database>;
let active: Awaited<ReturnType<typeof openMemory>>;
let sent: string[];
beforeEach(async () => {
  active = await openMemory();
  sent = [];
});
afterEach(() => active.close());

const run = (
  handler: (db: Db, hold: (name: string, fail?: boolean) => string) => Promise<void>,
  reports: string[] = [],
) =>
  runDatabaseInvocation(
    new Map([["main", active]]) as never,
    { report: (report) => reports.push(report.message) },
    async (invocation) => {
      const hold = (name: string, fail = false) => {
        const id = uuidv7();
        invocation.hold({
          kind: "publish",
          id,
          target: name,
          send: async () => {
            // The row written before the publish is visible to the consumer when the send runs.
            sent.push(`${name}:${await active.context.users.count()}`);
            if (fail) throw new Error("provider unavailable");
          },
        });
        return id;
      };
      await handler(invocation.database("main") as Db, hold);
    },
  );

test("held sends leave after the commit, in order, and never after a rollback", async () => {
  await run(async (db, hold) => {
    hold("before-first-write");
    await db.users.insert({ data: { email: "a@x" } });
    hold("after-write");
    expect(sent).toEqual([]);
  });
  expect(sent).toEqual(["before-first-write:1", "after-write:1"]);
  await expect(
    run(async (db, hold) => {
      hold("dropped");
      await db.users.insert({ data: { email: "b@x" } });
      throw new Error("rollback");
    }),
  ).rejects.toThrow("rollback");
  await run(async (_db, hold) => void hold("no-writes"));
  expect(sent).toEqual(["before-first-write:1", "after-write:1", "no-writes:1"]);
});

test("a send that fails after the commit is reported with its id and not retried", async () => {
  const reports: string[] = [];
  let id = "";
  await run(async (db, hold) => {
    await db.users.insert({ data: { email: "c@x" } });
    id = hold("orders.placed", true);
  }, reports);
  expect(sent).toEqual(["orders.placed:1"]);
  expect(reports).toEqual([
    `The publish ${id} to orders.placed failed after the commit; it was not retried.`,
  ]);
  expect(await active.context.users.count()).toBe(1);
});

test("run ids are UUIDv7 and sort by creation time", () => {
  const first = uuidv7();
  const second = uuidv7();
  expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(first.slice(0, 13) <= second.slice(0, 13)).toBe(true);
});
