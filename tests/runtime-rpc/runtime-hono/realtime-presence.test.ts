/**
 * The presence requirements of the realtime specification, against the gateway: two tabs of one
 * signed-in member are two connections and one member with an opaque ID, a backend read changes
 * nothing, and an unsubscribe releases the lease.
 */
import { afterEach, expect, test } from "vitest";
import { accessApplication } from "./realtime-access.fixture.js";

type Application = Awaited<ReturnType<typeof accessApplication>>;
const opened: Application[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((application) => application.close()));
});

async function open(application: Application) {
  const stream = await application.client()["relkit.realtime.subscribe"]({
    channel: "orders.updates",
    params: { id: "one" },
  });
  const iterator = stream[Symbol.asyncIterator]();
  for (;;) {
    const next = await iterator.next();
    if (next.done) throw new Error("the stream ended before caught-up");
    if (next.value.kind === "caught-up") return iterator;
  }
}

test("two tabs of one member are two connections and one member with an opaque ID", async () => {
  const application = await accessApplication({ members: true });
  opened.push(application);
  const tabs = [await open(application), await open(application)];
  const presence = (await application.presence()) as {
    connections: number;
    memberCount: number;
    members: readonly { id: string; info: unknown }[];
  };
  expect(presence).toMatchObject({ connections: 2, memberCount: 1 });
  expect(presence.members).toEqual([{ id: expect.any(String), info: { name: "Ada" } }]);
  // The member ID is derived on the server and never carries the identity it came from.
  expect(presence.members[0]!.id).not.toContain("viewer");
  await Promise.all(tabs.map((tab) => tab.return?.()));
  await expect.poll(() => application.connections(), { timeout: 5_000 }).toBe(0);
});

test("a backend presence read joins nothing and changes no count", async () => {
  const application = await accessApplication();
  opened.push(application);
  expect(await application.connections()).toBe(0);
  expect(await application.connections()).toBe(0);
  const tab = await open(application);
  const reads = [await application.presence(), await application.presence()];
  expect(reads.map((read) => read.connections)).toEqual([1, 1]);
  await tab.return?.();
  await expect.poll(() => application.connections(), { timeout: 5_000 }).toBe(0);
});
