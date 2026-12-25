import { renderHook } from "./hook-fixture.js";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  useNotificationPreferences,
  type NotificationPreference,
} from "../../src/react/notification-preferences-hook.js";
import { backend, fixtureApi, type FixtureRoute, type HeldAnswer } from "./backend-fixture.js";
import { until } from "./until-fixture.js";

interface Choice {
  readonly notification: string;
  readonly channel: "inbox" | "push";
  readonly enabled: boolean;
}

const { alerts } = fixtureApi<{
  readonly alerts: {
    readonly getPreferences: FixtureRoute<
      "query",
      unknown,
      { readonly notifications: readonly NotificationPreference[] }
    >;
    readonly setPreference: FixtureRoute<"mutation", Choice, Choice>;
  };
}>();

/** Serves the choices of two notifications; each change waits until the test answers it. */
function preferencesServer() {
  const push: Record<string, boolean> = { "orders.shipped": true, "orders.late": true };
  const answers: HeldAnswer[] = [];
  const server = {
    push,
    answers,
    readable: true,
    ...backend({
      queries: {
        "alerts.getPreferences": () => {
          if (!server.readable) throw new Response(null, { status: 503 });
          return {
            notifications: Object.entries(push).map(([notification, enabled]) => ({
              notification,
              channels: {
                inbox: { enabled: true, changeable: false },
                push: { enabled, changeable: true },
              },
            })),
          };
        },
      },
      mutations: {
        "alerts.setPreference": async (choice: Choice) => {
          answers.push(Promise.withResolvers<void>());
          await answers.at(-1)!.promise;
          push[choice.notification] = choice.enabled;
          return choice;
        },
      },
    }),
  };
  return server;
}

const render = () => renderHook(() => useNotificationPreferences(alerts), {});
const pushOf = (result: ReturnType<typeof useNotificationPreferences>) =>
  result.notifications.map(({ channels }) => channels.push?.enabled);

afterEach(() => vi.unstubAllGlobals());

it("shows a choice at once and keeps the server's answer", async () => {
  const server = preferencesServer();
  const hook = await render();
  expect(hook.renders[0]).toMatchObject({ notifications: [], isLoading: true, error: null });
  await until(() => expect(pushOf(hook.current())).toEqual([true, true]));
  const before = hook.renders.length;
  await act(async () => void hook.current().set("orders.shipped", "push", false));
  expect(pushOf(hook.current())).toEqual([false, true]);
  expect(hook.current().notifications[0]!.channels.inbox).toEqual({
    enabled: true,
    changeable: false,
  });
  await until(() => expect(server.answers).toHaveLength(1));
  server.readable = false;
  await act(async () => server.answers[0]!.resolve());
  await until(() => expect(hook.current().error).toMatchObject({ status: 503 }));
  const shown = hook.renders.slice(before).map((result) => pushOf(result)[0]);
  expect(shown.slice(shown.indexOf(false))).not.toContain(true);
  await hook.unmount();
});

it("sends choices in order, so the last one stays", async () => {
  const server = preferencesServer();
  const hook = await render();
  await until(() => expect(pushOf(hook.current())).toEqual([true, true]));
  await act(async () => {
    void hook.current().set("orders.shipped", "push", false);
    void hook.current().set("orders.shipped", "push", true);
    void hook.current().set("orders.shipped", "push", false);
  });
  expect(pushOf(hook.current())).toEqual([false, true]);
  for (const number of [1, 2, 3]) {
    await until(() => expect(server.answers).toHaveLength(number));
    await act(async () => server.answers[number - 1]!.resolve());
    expect(pushOf(hook.current())).toEqual([false, true]);
  }
  await until(() => expect(server.push["orders.shipped"]).toBe(false));
  await until(() => expect(hook.queryClient.isMutating()).toBe(0));
  expect(pushOf(hook.current())).toEqual([false, true]);
  await hook.unmount();
});

it("takes a refused choice back and keeps a newer one", async () => {
  const server = preferencesServer();
  const hook = await render();
  await until(() => expect(pushOf(hook.current())).toEqual([true, true]));
  await act(async () => {
    void hook.current().set("orders.shipped", "push", false);
    void hook.current().set("orders.late", "push", false);
  });
  expect(pushOf(hook.current())).toEqual([false, false]);
  await until(() => expect(server.answers).toHaveLength(1));
  await act(async () => server.answers[0]!.reject(new Response(null, { status: 409 })));
  await until(() => expect(pushOf(hook.current())).toEqual([true, false]));
  expect(hook.current().error).toMatchObject({ status: 409 });
  await until(() => expect(server.answers).toHaveLength(2));
  await act(async () => server.answers[1]!.resolve());
  await until(() => expect(hook.queryClient.isMutating()).toBe(0));
  await until(() => expect(pushOf(hook.current())).toEqual([true, false]));
  await hook.unmount();
});

it("shows none of the choices of the user before, not for one render", async () => {
  const server = preferencesServer();
  const hook = await render();
  await until(() => expect(pushOf(hook.current())).toEqual([true, true]));
  // The next user's choices are known already, so nothing waits for them.
  server.session = "session-bob";
  await hook.render({}, { identityKey: "bob" });
  await until(() => expect(pushOf(hook.current())).toEqual([true, true]));
  server.session = "session-ada";
  await hook.render({}, { identityKey: "ada" });
  await until(() => expect(pushOf(hook.current())).toEqual([true, true]));
  await act(async () => void hook.current().set("orders.late", "push", false));
  await until(() => expect(pushOf(hook.current())).toEqual([true, false]));
  const before = hook.renders.length;
  server.session = "session-bob";
  await hook.render({}, { identityKey: "bob" });
  await until(() => expect(pushOf(hook.current())).toEqual([true, true]));
  const shown = hook.renders.slice(before).map((result) => pushOf(result)[1]);
  expect(shown).not.toContain(false);
  await hook.unmount();
});
