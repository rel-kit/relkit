/**
 * What one `deliver` of `app.notifications` carries out (Labs, design D12): every call about a group
 * or a user that is due, a push that waits for what the user does, and a push that is taken back.
 */
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { createTestPushFake, type TestPushFake } from "../../packages/testing/src/index.ts";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { GROUP_FILES } from "./notifications-groups-app.ts";
import { PUSH_CONFIG, PUSH_PACKAGE } from "./notifications-push-adapters.ts";
import {
  MINUTE,
  notificationsApp,
  type NotificationsApp,
} from "./notifications-service-fixture.ts";

/** A push that waits two minutes, and is dropped once the inbox was seen. */
const DELAYED = `import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

export const delayed = defineNotification({
  input: s.object({}),
  content: () => ({ title: "Order placed", url: "/orders/1" }),
  channels: { inbox: true, push: { after: "2 minutes", unless: "seen", connection: "users" } },
});
`;

let users: TestPushFake;
let plain: TestPushFake;
let kept: NotificationsApp;
beforeAll(async () => {
  users = createTestPushFake();
  plain = createTestPushFake();
  kept = await notificationsApp(
    {
      ...GROUP_FILES,
      ...PUSH_PACKAGE,
      "relkit.config.ts": PUSH_CONFIG.replace(
        "users: herald()",
        'users: herald({ appUrl: "https://shop.example" })',
      ),
      "src/services/orders/notifications/delayed.notification.ts": DELAYED,
    },
    { replace: { providers: { push: { users, default: plain } } } },
  );
}, 300_000);
afterAll(() => kept?.close());
beforeEach(() => users.clear());
registerCommandCleanup();

const run = <Output>(file: string, word: string, given: object) =>
  kept.run<{ answer: Output }>(`functions/${file}.function.ts`, word, { given });
const change = (word: "addToGroup" | "removeFromGroup", user: string) =>
  run("change-group", "changeGroup", { word, group: "news", users: [user] });
const announce = async (name: string, to: string) =>
  (await run<{ id: string }>("announce", "announce", { name, to, input: { placed: "2026-12-24" } }))
    .answer;
const kinds = () => users.calls.map(({ kind }) => kind);

test("a user who joins and leaves a group is taken out by the same deliver", async () => {
  await change("addToGroup", "ada");
  await change("removeFromGroup", "ada");
  await kept.app.notifications.deliver();
  expect(users.calls).toEqual([
    { kind: "leave", entry: "users", group: "news", member: { kind: "user", userId: "ada" } },
  ]);
});

test("a user who is removed right after a join is forgotten by the same deliver", async () => {
  await change("addToGroup", "bo");
  await run("remove-user", "removeUser", { userId: "bo" });
  await kept.app.notifications.deliver();
  expect(users.calls).toContainEqual({ kind: "forget", entry: "users", userId: "bo" });
  expect(kinds()).not.toContain("join");
});

test("a sent push is taken back by the ID the fake gave it", async () => {
  const { notifications } = kept.app;
  const [first, second] = [await announce("herald", "ada"), await announce("herald", "bo")];
  await notifications.deliver();
  expect(kinds()).toEqual(["send", "send"]);

  users.clear();
  const ids: string[] = [];
  for (const { id } of [first, second]) {
    const { answer } = await run<object>("recall", "recall", { name: "herald", id });
    expect(answer).toMatchObject({ push: { recalling: 1 } });
    await notifications.deliver();
    ids.push(...users.calls.flatMap((call) => (call.kind === "cancel" ? [call.id] : [])));
    users.clear();
  }
  expect(new Set(ids).size).toBe(2);
});

test("a delayed push leaves when its time has come", async () => {
  await announce("delayed", "cleo");
  await kept.app.notifications.deliver();
  expect(users.calls).toEqual([]);
  await kept.app.clock.advance(3 * MINUTE);
  await kept.app.notifications.deliver();
  expect(kinds()).toEqual(["send"]);
});

test("a delayed push is dropped when the user saw the inbox before", async () => {
  await announce("delayed", "dee");
  kept.signIn("dee");
  await kept.call("markSeen");
  await kept.app.clock.advance(3 * MINUTE);
  await kept.app.notifications.deliver();
  expect(users.calls).toEqual([]);
});

test("a link is opened under the appUrl of the entry, and left out without one", async () => {
  kept.signIn("eve");
  await kept.call("registerDevice", {
    installationId: crypto.randomUUID(),
    adapter: "beacon",
    platform: "web",
    address: { kind: "token", token: "eve-browser" },
  });
  for (const name of ["herald", "arrived"]) await announce(name, "eve");
  await kept.app.notifications.deliver();
  const messageOf = ({ calls }: TestPushFake) =>
    calls.flatMap((call) => (call.kind === "send" ? [call.message] : [])).at(0);
  expect(messageOf(users)).toMatchObject({ url: "https://shop.example/orders/1" });
  expect(messageOf(plain)).toMatchObject({ title: "Order placed" });
  expect(messageOf(plain)).not.toHaveProperty("url");
});
