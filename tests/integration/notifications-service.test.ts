/**
 * The inbox and preference functions of the notifications service (Labs), called by a signed-in user
 * on SQLite: pages that a new row does not shift, counts that stop at their cap, rows of another
 * user treated as absent, the retention, and a choice kept per notification and channel.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import {
  DAY,
  MINUTE,
  NOW,
  notificationsApp,
  type NotificationsApp,
  type SeededItem,
} from "./notifications-service-fixture.ts";

interface Page {
  readonly items: readonly {
    readonly id: string;
    readonly title: string;
    readonly seenAt: string | null;
    readonly readAt: string | null;
    readonly archivedAt: string | null;
  }[];
  readonly nextCursor: string | null;
}
interface Summary {
  readonly unseen: number;
  readonly unread: number;
  readonly userId: string;
  readonly channel: string | null;
}

const notification = (name: string, options: string) => `
import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

export const ${name} = defineNotification({
  input: s.object({}),
  content: () => ({ title: "Text" }),
  ${options}
});
`;
const FILES = {
  "src/services/alerts/service.ts": `
import { defineNotificationsService } from "relkit/notifications";

export const alerts = defineNotificationsService({ inbox: { live: false, retention: "30 days" } });
`,
  "src/services/orders/notifications/order-delayed.notification.ts": notification(
    "orderDelayed",
    'title: "Delays", description: "When an order is late.", channels: { push: true },',
  ),
  "src/services/orders/notifications/offer.notification.ts": notification(
    "offer",
    'channels: { push: true }, preference: "optIn",',
  ),
  "src/services/orders/notifications/news.notification.ts": notification(
    "news",
    "broadcast: true,",
  ),
};

let app: NotificationsApp;
let users = 0;
/** Signs in a user of the test's own, so that no test sees another's rows. */
const newUser = () => {
  users += 1;
  const id = `user-${users}`;
  app.signIn(id);
  return id;
};
const titles = (page: Page) => page.items.map((item) => item.title);
const rows = (count: number, userId: string): readonly SeededItem[] =>
  Array.from({ length: count }, (_, index) => ({ title: `n${index}`, userId }));

beforeAll(async () => {
  app = await notificationsApp(FILES);
}, 120_000);
afterAll(() => app.close());
registerCommandCleanup();

test("a row that arrives between two pages repeats none and hides none", async () => {
  const userId = newUser();
  // Three rows share a time, so the ID decides between them.
  await app.seed(
    [5, 3, 3, 3, 1].map((age, index) => ({
      title: `n${index}`,
      userId,
      createdAt: new Date(NOW - age * MINUTE),
    })),
  );

  const first = await app.call<Page>("listInbox", { limit: 2 });
  expect(titles(first)[0]).toBe("n4");
  await app.seed([{ title: "new", userId }]);
  const second = await app.call<Page>("listInbox", { limit: 2, cursor: first.nextCursor });
  const third = await app.call<Page>("listInbox", { limit: 2, cursor: second.nextCursor });

  expect([first, second, third].flatMap(titles).sort()).toEqual(["n0", "n1", "n2", "n3", "n4"]);
  expect(titles(third)).toEqual(["n0"]);
  expect(third.nextCursor).toBeNull();
  expect(titles(await app.call<Page>("listInbox", { limit: 1 }))).toEqual(["new"]);
});

test("what the application sends is in the user's inbox", async () => {
  const userId = newUser();
  expect(await app.shipOrder({ orderId: "ord_1042", userId })).toEqual({ shipped: true });
  const { items } = await app.call<Page>("listInbox");
  expect(items).toMatchObject([{ title: "Your order is on its way", seenAt: null }]);
});

test("a cursor that listInbox did not give is refused", async () => {
  newUser();
  await expect(app.call("listInbox", { cursor: "1' or 1=1" })).rejects.toThrow();
  await expect(app.call("listInbox", { limit: 101 })).rejects.toThrow();
});

test("each count stops at 100", async () => {
  const userId = newUser();
  await app.seed(rows(99, userId));
  const summary = { userId, channel: null };
  expect(await app.call<Summary>("getSummary")).toEqual({ ...summary, unseen: 99, unread: 99 });
  await app.seed(rows(6, userId));
  expect(await app.call<Summary>("getSummary")).toEqual({ ...summary, unseen: 100, unread: 100 });
});

test("seen, read and archived are separate", async () => {
  const userId = newUser();
  const [first, second] = await app.seed(rows(3, userId));

  expect(await app.call("markSeen")).toEqual({ changed: 3 });
  expect(await app.call("markSeen")).toEqual({ changed: 0 });
  expect(await app.call<Summary>("getSummary")).toMatchObject({ unseen: 0, unread: 3 });

  expect(await app.call("markRead", { ids: [first!] })).toEqual({ changed: 1 });
  expect(await app.call("markRead", { ids: [first!] })).toEqual({ changed: 0 });
  expect(titles(await app.call<Page>("listInbox", { filter: "unread" })).sort()).toEqual([
    "n1",
    "n2",
  ]);

  expect(await app.call("archive", { ids: [second!] })).toEqual({ changed: 1 });
  expect(titles(await app.call<Page>("listInbox")).sort()).toEqual(["n0", "n2"]);
  const archived = await app.call<Page>("listInbox", { filter: "archived" });
  expect(archived.items).toMatchObject([{ title: "n1", readAt: null }]);

  expect(await app.call("markRead", { all: true })).toEqual({ changed: 1 });
  expect(await app.call<Summary>("getSummary")).toMatchObject({ unread: 0 });
});

test("a row that is read or archived was seen", async () => {
  const userId = newUser();
  const [first, second] = await app.seed(rows(2, userId));
  await app.call("markRead", { ids: [first!] });
  await app.call("archive", { ids: [second!] });
  expect(await app.call<Summary>("getSummary")).toMatchObject({ unseen: 0 });
  const { items } = await app.call<Page>("listInbox", { filter: "archived" });
  expect(items[0]?.seenAt).toBe(new Date(NOW).toISOString());
});

test("markRead takes IDs or all, and refuses both and neither", async () => {
  const [first] = await app.seed(rows(2, newUser()));
  const invalid = { name: "InvocationValidationError" };
  await expect(app.call("markRead", {})).rejects.toMatchObject(invalid);
  await expect(app.call("markRead", { ids: [first!], all: true })).rejects.toMatchObject(invalid);
  expect(await app.call<Summary>("getSummary")).toMatchObject({ unread: 2 });
  expect(await app.call("markRead", { ids: [first!] })).toEqual({ changed: 1 });
  expect(await app.call("markRead", { all: true })).toEqual({ changed: 1 });
});

test("the rows of another user are absent", async () => {
  const owner = newUser();
  const [id] = await app.seed(rows(1, owner));
  newUser();
  expect(await app.call("markRead", { ids: [id!] })).toEqual({ changed: 0 });
  expect(await app.call("archive", { ids: [id!] })).toEqual({ changed: 0 });
  expect(await app.call("markRead", { all: true })).toEqual({ changed: 0 });
  expect(await app.call("markSeen")).toEqual({ changed: 0 });
  expect(titles(await app.call<Page>("listInbox"))).toEqual([]);

  app.signIn(owner);
  expect(await app.call<Summary>("getSummary")).toMatchObject({ unseen: 1, unread: 1 });
});

test("rows older than the retention, and rows kept for a push alone, are not in the inbox", async () => {
  const userId = newUser();
  const [old] = await app.seed([
    { title: "old", userId, createdAt: new Date(NOW - 30 * DAY - MINUTE) },
    { title: "kept", userId, createdAt: new Date(NOW - 30 * DAY + MINUTE) },
    { title: "push", userId, inbox: false },
  ]);
  expect(titles(await app.call<Page>("listInbox"))).toEqual(["kept"]);
  expect(await app.call<Summary>("getSummary")).toMatchObject({ unseen: 1, unread: 1 });
  expect(await app.call("markRead", { ids: [old!] })).toEqual({ changed: 0 });
});

test("a choice is kept per notification and channel", async () => {
  newUser();
  const free = (enabled: boolean) => ({ enabled, changeable: true });
  const fixed = { enabled: true, changeable: false };
  const listed = {
    welcome: { notification: "notifications.welcome", channels: { inbox: free(true) } },
    offer: { notification: "orders.offer", channels: { inbox: free(true), push: free(false) } },
    delayed: {
      notification: "orders.orderDelayed",
      title: "Delays",
      description: "When an order is late.",
      channels: { inbox: free(true), push: free(true) },
    },
    shipped: { notification: "orders.orderShipped", channels: { inbox: fixed, push: fixed } },
  };
  // The broadcast is not in the list.
  expect(await app.call("getPreferences")).toEqual({ notifications: Object.values(listed) });

  const choose = (notification: string, channel: string, enabled: boolean) =>
    app.call("setPreference", { notification, channel, enabled });
  await choose("orders.orderDelayed", "push", true);
  expect(await choose("orders.orderDelayed", "push", false)).toEqual({
    notification: "orders.orderDelayed",
    channel: "push",
    enabled: false,
  });
  await choose("orders.offer", "push", true);
  const chosen = {
    ...listed,
    offer: { ...listed.offer, channels: { inbox: free(true), push: free(true) } },
    delayed: { ...listed.delayed, channels: { inbox: free(true), push: free(false) } },
  };
  expect(await app.call("getPreferences")).toEqual({ notifications: Object.values(chosen) });

  newUser();
  expect(await app.call("getPreferences")).toEqual({ notifications: Object.values(listed) });
});

test.each([
  ["orders.orderShipped", "push", "alerts.preferenceRequired"],
  ["orders.news", "push", "alerts.preferenceUnknown"],
  ["orders.missing", "inbox", "alerts.preferenceUnknown"],
  ["notifications.welcome", "push", "alerts.preferenceUnknown"],
])("a choice for %s by %s is refused as %s", async (name, channel, code) => {
  newUser();
  const refused = app.call("setPreference", { notification: name, channel, enabled: false });
  await expect(refused).rejects.toMatchObject({ id: code });
});

test.each([
  ["listInbox", {}],
  ["getSummary", {}],
  ["markSeen", {}],
  ["markRead", { all: true }],
  ["archive", { ids: ["7f1c2b7e-6f1d-4f0a-9d0f-0c5b1c1f2a3b"] }],
  ["getPreferences", {}],
  ["setPreference", { notification: "orders.offer", channel: "push", enabled: true }],
])("%s without a session fails as unauthenticated", async (word, input) => {
  app.signIn(null);
  await expect(app.call(word, input)).rejects.toMatchObject({ id: "unauthenticated", status: 401 });
});

test("the tables are in the database its option names, beside the default one", async () => {
  const separate = await notificationsApp({
    "relkit.config.ts": `
import { defineApp, defineEnv } from "relkit/config";
import { sqlite } from "relkit/database";

export default defineApp({
  id: "notifications-app",
  env: defineEnv({}),
  database: { default: sqlite(), messages: sqlite({ path: "messages.db" }) },
});
`,
    "src/services/database/service.ts": `
import { defineDatabase } from "relkit/database";
import { Order } from "./entities/order.entity.js";

export const database = defineDatabase({ default: true, entities: { orders: Order } });
`,
    "src/services/messages/service.ts": `
import { defineDatabase, defineEntity } from "relkit/database";

const Message = defineEntity("Message", (t) => ({ id: t.id(), text: t.string() }));
export const messages = defineDatabase({ connection: "messages", entities: { texts: Message } });
`,
    "src/services/alerts/service.ts": `
import { defineNotificationsService } from "relkit/notifications";

export const alerts = defineNotificationsService({ database: "messages", inbox: { live: false } });
`,
    // The application's report reads the tables where the default service has them.
    "src/services/reports/functions/count-unread.function.ts": `
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const countUnread = defineFunction({
  input: s.object({}),
  output: s.number(),
  dependencies: { databases: ["messages"] },
  handler: (_input, context) => context.databases.messages.alertsItems.count({}),
});
`,
  });
  try {
    separate.signIn("ada");
    expect(await separate.call("listInbox")).toEqual({ items: [], nextCursor: null });
  } finally {
    await separate.close();
  }
}, 120_000);
