import { renderHook, type HookOptions } from "./hook-fixture.js";
import { focusManager, keepPreviousData, QueryClient } from "@tanstack/react-query";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  useNotifications,
  type NotificationCreated,
  type UseNotificationsOptions,
} from "../../src/react/notifications-hook.js";
import { checkpoint } from "../realtime/session-fixture.js";
import { channels, type FixtureSubscription } from "./channel-fixture.js";
import { alerts, inboxServer, item } from "./inbox-fixture.js";
import { until } from "./until-fixture.js";

const useAlerts = (options: UseNotificationsOptions) => useNotifications(alerts, options);
const render = (options: UseNotificationsOptions = {}, tree: HookOptions = {}) =>
  renderHook(useAlerts, options, tree);
const titles = (inbox: ReturnType<typeof useAlerts>) => inbox.items.map(({ title }) => title);

const created = (number: number) => {
  const { id, notification, title, body, url } = item(number);
  const payload: NotificationCreated = { id, notification, title, body, url };
  return { kind: "event", checkpoint: checkpoint("2"), event: "created", payload } as const;
};
const subscribed = async (opened: readonly FixtureSubscription[]) => {
  await until(() => expect(opened).toHaveLength(1));
  return opened[0]!;
};

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("shows a live notification once, with its counts", async () => {
  const opened = channels();
  const server = inboxServer([item(1)]);
  const arrived: string[] = [];
  const hook = await render({ onCreated: ({ title }) => arrived.push(title) });
  const channel = await subscribed(opened);
  expect(channel).toMatchObject({ channel: "alerts.inbox", params: { userId: "session-ada" } });
  expect(hook.current()).toMatchObject({ unseen: 1, unread: 1, isLoading: false, hasMore: false });

  server.items = [item(2), ...server.items];
  await channel.frame(created(2));
  await until(() => expect(titles(hook.current())).toEqual(["Order 2", "Order 1"]));
  await until(() => expect(hook.current()).toMatchObject({ unseen: 2, unread: 2 }));
  expect(arrived).toEqual(["Order 2"]);
  await hook.unmount();
});

it("loses no row that comes while the inbox is being read", async () => {
  const opened = channels();
  const server = inboxServer([item(1)]);
  const hook = await render();
  const channel = await subscribed(opened);
  const slow = Promise.withResolvers<void>();
  server.before = (route) => (route === "listInbox" ? slow.promise : undefined);
  const before = server.count("listInbox");
  await channel.frame({
    kind: "event",
    checkpoint: checkpoint("2"),
    event: "updated",
    payload: {},
  });
  await until(() => expect(server.count("listInbox")).toBe(before + 1));

  // The running read has answered from the old rows; three events later one more read is enough.
  server.items = [item(4), item(3), item(2), ...server.items];
  for (const number of [2, 3, 4]) await channel.frame(created(number));
  server.before = () => undefined;
  await act(async () => slow.resolve());
  await until(() =>
    expect(titles(hook.current())).toEqual(["Order 4", "Order 3", "Order 2", "Order 1"]),
  );
  expect(server.count("listInbox")).toBe(before + 2);
  await hook.unmount();
});

it("does not take the answer of a first read that is older than the event", async () => {
  const opened = channels();
  const server = inboxServer([item(1)]);
  const slow = Promise.withResolvers<void>();
  server.before = (route) => (route === "listInbox" ? slow.promise : undefined);
  const hook = await render();
  const channel = await subscribed(opened);
  await until(() => expect(server.count("listInbox")).toBe(1));
  server.items = [item(2), ...server.items];
  server.before = () => undefined;
  await channel.frame(created(2));
  await act(async () => slow.resolve());
  await until(() => expect(titles(hook.current())).toEqual(["Order 2", "Order 1"]));
  await hook.unmount();
});

it.each([
  ["a reconnect", { kind: "caught-up", checkpoint: checkpoint("3") } as const],
  ["a gap", { kind: "gap", checkpoint: checkpoint("3"), reason: "expired" } as const],
])("reads the inbox again after %s", async (_name, frame) => {
  const opened = channels();
  const server = inboxServer([item(1)]);
  const hook = await render();
  const channel = await subscribed(opened);
  server.items = [item(2), ...server.items];
  await channel.frame(frame);
  await until(() => expect(titles(hook.current())).toEqual(["Order 2", "Order 1"]));
  await hook.unmount();
});

it("catches up once for each connection, and again when that read failed", async () => {
  const opened = channels();
  const server = inboxServer([item(1)]);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const hook = await render({}, { queryClient });
  const channel = await subscribed(opened);
  const caughtUp = () => channel.frame({ kind: "caught-up", checkpoint: checkpoint("1") });
  const before = server.count("listInbox");
  const reads = (count: number) =>
    until(() => expect(server.count("listInbox")).toBe(before + count));
  await caughtUp();
  await reads(1);
  await until(() => expect(queryClient.isFetching()).toBe(0));
  // The server repeats its frame while the channel is quiet.
  await caughtUp();
  await caughtUp();
  expect(server.count("listInbox")).toBe(before + 1);

  await channel.status("stale");
  await channel.status("connected");
  server.items = [item(2), ...server.items];
  server.before = () => Promise.reject(new Error("offline"));
  await caughtUp();
  await reads(2);
  await until(() => expect(hook.current().error).toBeDefined());
  await until(() => expect(queryClient.isFetching()).toBe(0));
  expect(titles(hook.current())).toEqual(["Order 1"]);
  server.before = () => undefined;
  await caughtUp();
  await until(() => expect(titles(hook.current())).toEqual(["Order 2", "Order 1"]));
  await until(() => expect(queryClient.isFetching()).toBe(0));
  await caughtUp();
  await until(() => expect(queryClient.isFetching()).toBe(0));
  expect(server.count("listInbox")).toBe(before + 3);
  await hook.unmount();
});

it("reads the inbox again when the window is back in front", async () => {
  const opened = channels();
  const server = inboxServer([item(1)]);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: Infinity } },
  });
  const hook = await render({}, { queryClient });
  await subscribed(opened);
  server.items = [item(2), ...server.items];
  await act(async () => focusManager.setFocused(false));
  await act(async () => focusManager.setFocused(true));
  await until(() => expect(titles(hook.current())).toEqual(["Order 2", "Order 1"]));
  await hook.unmount();
});

it("polls once a minute only when the service has no channel", async () => {
  vi.useFakeTimers({ now: 0 });
  const opened = channels();
  const server = inboxServer([item(1)]);
  server.channel = null;
  const hook = await render();
  await until(() => expect(hook.current().unread).toBe(1));
  expect(opened).toHaveLength(0);
  const before = server.count("listInbox");
  server.items = [item(2), ...server.items];
  await act(() => vi.advanceTimersByTimeAsync(61_000));
  await until(() => expect(titles(hook.current())).toEqual(["Order 2", "Order 1"]));
  expect(hook.current().unread).toBe(2);
  expect(server.count("listInbox")).toBe(before + 1);

  server.channel = "alerts.inbox";
  await act(() => hook.current().refetch());
  await subscribed(opened);
  const live = server.count("listInbox");
  await act(() => vi.advanceTimersByTimeAsync(300_000));
  expect(server.count("listInbox")).toBe(live);
  await hook.unmount();
});

it("shows nothing of the previous user, not for one render", async () => {
  const opened = channels();
  const server = inboxServer([item(1)]);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { placeholderData: keepPreviousData } },
  });
  const hook = await render({}, { queryClient });
  await subscribed(opened);
  server.session = "session-bob";
  server.items = [];
  const seenByAda = hook.renders.length;
  await hook.render({}, { identityKey: "bob" });
  await until(() => expect(opened.at(-1)!.params).toEqual({ userId: "session-bob" }));
  const seenByBob = hook.renders.slice(seenByAda);
  expect(seenByBob[0]).toMatchObject({ isLoading: true });
  expect(seenByBob.flatMap(({ items }) => items)).toEqual([]);
  expect(seenByBob.every(({ unread, unseen }) => unread + unseen === 0)).toBe(true);
  expect(opened[0]!.closed).toBe(true);

  await hook.render({}, { identityKey: null });
  expect(hook.current()).toMatchObject({ items: [], isLoading: false, unread: 0 });
  expect(opened.every(({ closed }) => closed)).toBe(true);
  await hook.unmount();
});

it("loads older rows, also while a new one arrives", async () => {
  const opened = channels();
  const server = inboxServer([item(4), item(3), item(2), item(1)]);
  const hook = await render({ pageSize: 2 });
  const channel = await subscribed(opened);
  await until(() => expect(hook.current().hasMore).toBe(true));
  server.items = [item(5), ...server.items];
  await act(async () => {
    void hook.current().loadMore();
    void hook.current().loadMore();
  });
  await channel.frame(created(5));
  await until(() =>
    expect(titles(hook.current())).toEqual(["Order 5", "Order 4", "Order 3", "Order 2"]),
  );
  await act(() => hook.current().loadMore());
  await until(() => expect(titles(hook.current())).toHaveLength(5));
  expect(hook.current().hasMore).toBe(false);
  await hook.unmount();
});

it("reads nothing while it is disabled", async () => {
  const opened = channels();
  const server = inboxServer([item(1)]);
  const hook = await render({ enabled: false });
  await act(() => hook.current().refetch());
  expect(server.calls).toEqual([]);
  expect(opened).toEqual([]);
  expect(hook.current()).toMatchObject({ items: [], isLoading: false });
  await hook.unmount();
});
