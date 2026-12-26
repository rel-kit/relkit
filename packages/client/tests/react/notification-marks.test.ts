import { renderHook, type HookOptions } from "./hook-fixture.js";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  useNotifications,
  type UseNotificationsOptions,
} from "../../src/react/notifications-hook.js";
import type { HeldAnswer } from "./backend-fixture.js";
import { channels } from "./channel-fixture.js";
import { alerts, inboxServer, item, type InboxServer } from "./inbox-fixture.js";
import { settled, until } from "./until-fixture.js";

const useAlerts = (options: UseNotificationsOptions) => useNotifications(alerts, options);
const unread = (inbox: ReturnType<typeof useAlerts>) =>
  inbox.items.filter(({ readAt }) => readAt === null).map(({ id }) => id);

async function openInbox(
  server: InboxServer,
  options: UseNotificationsOptions = {},
  tree: HookOptions = {},
) {
  const hook = await renderHook(useAlerts, options, tree);
  await until(() => {
    expect(hook.current().items).toHaveLength(server.items.length);
    expect(hook.current().unread).toBe(server.items.length);
  });
  return hook;
}

/** Holds each call of a route until the test answers it. */
function held(server: InboxServer, route: string) {
  const calls: HeldAnswer[] = [];
  server.before = (name) => {
    if (name !== route) return undefined;
    calls.push(Promise.withResolvers<void>());
    return calls.at(-1)!.promise;
  };
  return calls;
}

/** Waits for the mark at the server: one still on its way when its test ends reaches the next one's. */
const arrived = (server: InboxServer) => until(() => expect(server.count("markRead")).toBe(1));

const refused = () => Response.json({ status: 500, code: "failed" }, { status: 500 });

beforeEach(() => void channels());
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("shows a row as read before the server answers, and never as unread after it", async () => {
  const server = inboxServer([item(2), item(1)]);
  const calls = held(server, "markRead");
  const hook = await openInbox(server);
  const before = hook.renders.length;
  await act(async () => void hook.current().markRead("item-2"));
  expect(unread(hook.current())).toEqual(["item-1"]);
  expect(hook.current()).toMatchObject({ unread: 1, unseen: 1 });
  const marked = hook.renders.length;

  await until(() => expect(calls).toHaveLength(1));
  const reads = server.count("listInbox");
  await act(async () => calls[0]!.resolve());
  await until(() => expect(server.count("listInbox")).toBe(reads + 1));
  await until(() => expect(hook.current().items[0]!.readAt).toBe("2026-02-01T00:00:00.000Z"));
  expect(marked).toBeGreaterThan(before);
  expect(hook.renders.slice(marked).every((inbox) => inbox.unread === 1)).toBe(true);
  expect(hook.renders.slice(marked).every((inbox) => unread(inbox).length === 1)).toBe(true);
  await hook.unmount();
});

it("counts a mark once when the counts arrive before the rows", async () => {
  const server = inboxServer([item(2), item(1)]);
  const hook = await openInbox(server);
  const rows = Promise.withResolvers<void>();
  const marking = Promise.withResolvers<void>();
  // The server has the mark, its answer is on the way, and another event has the inbox read again.
  server.before = (route) => {
    if (route === "markRead") {
      server.items = server.items.map((row) =>
        row.id === "item-2" ? { ...row, seenAt: row.createdAt, readAt: row.createdAt } : row,
      );
      return marking.promise;
    }
    return route === "listInbox" ? rows.promise : undefined;
  };
  const reads = server.count("getSummary");
  await act(async () => void hook.current().markRead("item-2"));
  await arrived(server);
  await act(async () => void hook.current().refetch());
  await until(() => expect(server.count("getSummary")).toBe(reads + 1));
  const before = hook.renders.length;
  await settled();
  expect(hook.current()).toMatchObject({ unread: 1, unseen: 1 });
  await act(async () => rows.resolve());
  await act(async () => marking.resolve());
  await until(() => expect(hook.current().items[0]!.readAt).not.toBeNull());
  expect(hook.renders.slice(before).every(({ unread: count }) => count === 1)).toBe(true);
  await hook.unmount();
});

it("takes a refused mark back and keeps a newer one", async () => {
  const server = inboxServer([item(2), item(1)]);
  const calls = held(server, "markRead");
  const hook = await openInbox(server);
  await act(async () => void hook.current().markRead("item-1"));
  await until(() => expect(calls).toHaveLength(1));
  await act(async () => void hook.current().markRead("item-2"));
  await until(() => expect(calls).toHaveLength(2));
  expect(unread(hook.current())).toEqual([]);

  await act(async () => calls[0]!.reject(refused()));
  await until(() => expect(hook.current().error).toMatchObject({ status: 500 }));
  expect(unread(hook.current())).toEqual(["item-1"]);
  expect(hook.current()).toMatchObject({ unread: 1, unseen: 1 });

  await act(async () => calls[1]!.resolve());
  await until(() => expect(server.items[0]!.readAt).not.toBeNull());
  await until(() => expect(unread(hook.current())).toEqual(["item-1"]));
  await hook.unmount();
});

it("keeps an accepted mark when the read after it fails", async () => {
  const server = inboxServer([item(2), item(1)]);
  const hook = await openInbox(server);
  server.before = (route) => {
    if (route !== "markRead") throw refused();
  };
  await act(() => hook.current().markRead("item-2"));
  await until(() => expect(unread(hook.current())).toEqual(["item-1"]));
  expect(hook.current().unread).toBe(1);
  await hook.unmount();
});

it("empties the counts at once when everything is marked", async () => {
  const server = inboxServer([item(2), item(1)]);
  const calls = held(server, "markSeen");
  const hook = await openInbox(server);
  await act(async () => void hook.current().markSeen());
  expect(hook.current()).toMatchObject({ unseen: 0, unread: 2 });
  await act(async () => void hook.current().markAllRead());
  expect(hook.current()).toMatchObject({ unseen: 0, unread: 0 });
  await until(() => expect(calls).toHaveLength(1));
  await act(async () => calls[0]!.resolve());
  await until(() => expect(server.items.every(({ readAt }) => readAt !== null)).toBe(true));
  await hook.unmount();
});

it("takes read and archived rows out of the filters that do not list them", async () => {
  const server = inboxServer([item(3), item(2), item(1)]);
  const hook = await openInbox(server, { filter: "unread" });
  server.before = (route) => (route.startsWith("mark") ? new Promise(() => undefined) : undefined);
  await act(async () => void hook.current().markRead("item-3"));
  expect(hook.current().items.map(({ id }) => id)).toEqual(["item-2", "item-1"]);
  await act(() => hook.current().archive("item-1"));
  expect(hook.current().items.map(({ id }) => id)).toEqual(["item-2"]);
  expect(hook.current().unread).toBe(1);
  await arrived(server);
  await hook.unmount();
});

it("leaves a count of 100 alone, for there may be more above it", async () => {
  const server = inboxServer(Array.from({ length: 100 }, (_, index) => item(100 - index)));
  held(server, "markRead");
  const hook = await openInbox(server, { pageSize: 100 });
  await act(async () => void hook.current().markRead("item-100"));
  expect(unread(hook.current())).toHaveLength(99);
  expect(hook.current().unread).toBe(100);
  await arrived(server);
  await hook.unmount();
});

it("sends nothing for no IDs, and hides the previous user's failure", async () => {
  const server = inboxServer([item(1)]);
  const hook = await openInbox(server);
  await act(() => hook.current().markRead());
  expect(server.count("markRead")).toBe(0);
  server.before = (route) => {
    if (route === "archive") throw refused();
  };
  await act(() => hook.current().archive("item-1"));
  expect(hook.current().error).toMatchObject({ status: 500 });
  expect(hook.current().items).toHaveLength(1);
  server.session = "session-bob";
  const before = hook.renders.length;
  await hook.render({}, { identityKey: "bob" });
  expect(hook.renders.slice(before).every(({ error }) => error === null)).toBe(true);
  await hook.unmount();
});

it("shares a mark between two components of one page", async () => {
  const server = inboxServer([item(2), item(1)]);
  held(server, "markRead");
  const hook = await renderHook(
    () => ({ badge: useNotifications(alerts, { pageSize: 5 }), page: useNotifications(alerts) }),
    {},
  );
  await until(() => {
    expect(hook.current().badge.items).toHaveLength(2);
    expect(hook.current().page.items).toHaveLength(2);
  });
  await act(async () => void hook.current().page.markRead("item-1"));
  expect(hook.current().badge.unread).toBe(1);
  expect(hook.current().page.unread).toBe(1);
  await arrived(server);
  await hook.unmount();
});

it("counts none of the marks of the user before", async () => {
  const server = inboxServer([item(3), item(2), item(1)]);
  held(server, "markRead");
  const hook = await openInbox(server);
  await act(async () => void hook.current().markRead("item-3"));
  await until(() => expect(hook.current().unread).toBe(2));
  await arrived(server);
  await act(async () => void hook.current().refetch());
  const before = hook.renders.length;
  server.session = "session-bob";
  await hook.render({}, { identityKey: "bob" });
  await until(() => expect(hook.current().items).toHaveLength(3));
  const counts = hook.renders.slice(before).map(({ unread: count }) => count);
  expect(counts.filter((count) => count !== 0 && count !== 3)).toEqual([]);
  await hook.unmount();
});
