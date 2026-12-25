/**
 * `app.notifications` and `createTestPushFake` of `@relkit/testing` (Labs, design D12): a push waits
 * for the test clock and `deliver`, an entry without a replacement keeps it in memory, and a
 * replaced one gets every call the application makes.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { createTestPushFake, type TestPushFake } from "../../packages/testing/src/index.ts";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { GROUP_FILES } from "./notifications-groups-app.ts";
import { PUSH_CONFIG, PUSH_PACKAGE } from "./notifications-push-adapters.ts";
import {
  MINUTE,
  NOW,
  notificationsApp,
  type NotificationsApp,
} from "./notifications-service-fixture.ts";

/** A task that tells a user, and then fails when asked to. */
const TASK = `import { defineTask } from "relkit/tasks";
import { s } from "relkit/schema";

export const remind = defineTask({
  version: "1",
  connection: "work",
  execution: "durable",
  input: s.object({ to: s.string(), fail: s.boolean().default(false) }),
  output: s.string(),
  dependencies: { notifications: ["orders.orderShipped"] },
  handler: async ({ to, fail }, context) => {
    const input = { orderId: "ord_task", carrier: "Falcon Freight" };
    const receipt = await context.notifications.orders.orderShipped.send({ to, input });
    if (fail) throw new Error("The task failed after its send.");
    return receipt.channels.inbox;
  },
});
`;

const FILES = {
  ...GROUP_FILES,
  ...PUSH_PACKAGE,
  // A task needs a job service. The harness gives it a fake, so no Postgres server is asked for.
  "relkit.config.ts": PUSH_CONFIG.replace("sqlite() }", "sqlite(), work: postgres() }").replace(
    'import { sqlite } from "relkit/database";',
    'import { sqlite } from "relkit/database";\nimport { postgres } from "@relkit/postgres";',
  ),
  "src/services/orders/tasks/remind.task.ts": TASK,
};
const device = (token: string) => ({
  installationId: crypto.randomUUID(),
  adapter: "beacon",
  platform: "web",
  address: { kind: "token", token },
});

let users: TestPushFake;
let kept: NotificationsApp;
beforeAll(async () => {
  users = createTestPushFake();
  kept = await notificationsApp(FILES, { replace: { providers: { push: { users } } } });
  kept.signIn("ada");
  await kept.call("registerDevice", device("ada-browser"));
}, 300_000);
afterAll(() => kept?.close());
registerCommandCleanup();

const given = (value: object) => ({ given: value });
/** Sends one of the notifications of the push application. */
const place = (name: string, to: string) =>
  kept.run("functions/place.function.ts", "place", { name, to: [to] });

test("a push waits for its time, and deliver keeps it in memory", async () => {
  const { notifications, clock } = kept.app;
  await place("placed", "ada");
  await notifications.deliver();
  expect(await notifications.sent()).toEqual([]);

  await clock.advance(2 * MINUTE);
  await notifications.deliver();
  expect(await notifications.sent()).toMatchObject([
    {
      notification: "orders.placed",
      entry: "default",
      userId: "ada",
      to: null,
      title: "Order placed",
      url: "/orders/1",
      device: { platform: "web" },
      createdAt: new Date(NOW + 2 * MINUTE).toISOString(),
    },
  ]);
  expect(JSON.stringify(await notifications.sent())).not.toContain("ada-browser");
});

test("inbox lists the items of a user, newest first", async () => {
  const { notifications, clock } = kept.app;
  await clock.advance(MINUTE);
  await place("quiet", "ada");
  const items = await notifications.inbox("ada");
  expect(items.map(({ notification }) => notification)).toEqual(["orders.quiet", "orders.placed"]);
  expect(items[0]).toMatchObject({ title: "Order placed", readAt: null, archivedAt: null });
  expect(await notifications.inbox("bo")).toEqual([]);
});

test("a broadcast is in sent with its audience", async () => {
  const { notifications } = kept.app;
  const post = { name: "post", to: { group: "news" }, input: {} };
  await kept.run("functions/announce.function.ts", "announce", given(post));
  await notifications.deliver();
  expect((await notifications.sent()).at(-1)).toMatchObject({
    notification: "orders.post",
    userId: null,
    to: { group: "news" },
    device: null,
  });
});

test("the fake records which user joined which group, and what was sent to whom", async () => {
  const { notifications, fakes } = kept.app;
  expect(fakes.providers.push?.users).toBe(users);
  const change = { word: "addToGroup", group: "news", users: ["bo"] };
  await kept.run("functions/change-group.function.ts", "changeGroup", given(change));
  await place("herald", "bo");
  await notifications.deliver();

  const member = { kind: "user", userId: "bo" };
  expect(users.calls).toHaveLength(2);
  expect(users.calls).toContainEqual({ kind: "join", entry: "users", group: "news", member });
  expect(users.calls).toContainEqual(
    expect.objectContaining({
      kind: "send",
      entry: "users",
      target: member,
      message: expect.objectContaining({ title: "Order placed" }),
    }),
  );
  expect((await notifications.sent()).at(-1)).toMatchObject({ entry: "users", userId: "bo" });
});

test("a push the fake turns away is tried again when the clock says so", async () => {
  const { notifications, clock } = kept.app;
  const before = (await notifications.sent()).length;
  users.clear();
  users.answer({ status: "retry", reason: "HTTP 429", retryAfterMs: MINUTE });
  await place("herald", "cleo");
  await notifications.deliver();
  await notifications.deliver();
  expect(users.calls).toHaveLength(1);
  expect(await notifications.sent()).toHaveLength(before);

  users.answer({ status: "accepted", id: "msg_1" });
  await clock.advance(2 * MINUTE);
  await notifications.deliver();
  expect(users.calls).toHaveLength(2);
  expect(await notifications.sent()).toHaveLength(before + 1);
});

test("a task sends, and its failure does not take the send back", async () => {
  const remind = (input: object) => kept.run("tasks/remind.task.ts", "remind", input);
  expect(await remind({ to: "dee" })).toBe("stored");
  await expect(remind({ to: "eve", fail: true })).rejects.toThrow();
  const inbox = await kept.app.notifications.inbox("eve");
  expect(inbox).toMatchObject([{ body: "Order ord_task left with Falcon Freight." }]);
});
