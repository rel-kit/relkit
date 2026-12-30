import { renderHook } from "./hook-fixture.js";
import { afterEach, expect, it, vi } from "vitest";
import { act } from "react";
import { useChannel } from "../../src/react/realtime-hook.js";
import { useRelkitClient } from "../../src/react/context.js";
import type { ChannelSelector } from "../../src/react/registry.types.js";
import { checkpoint } from "../realtime/session-fixture.js";
import { backend } from "./backend-fixture.js";
import { channels } from "./channel-fixture.js";
import { until } from "./until-fixture.js";

interface Props {
  readonly enabled?: boolean;
  readonly onCaughtUp?: () => Promise<void>;
}

const useOrders = (props: Props) => ({
  ...useChannel("orders.updates" as ChannelSelector, { params: {} as never, ...props }),
  client: useRelkitClient(),
});

const idle = { status: "idle", caughtUp: false };

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("opens while enabled, stays closed while not, and opens without the option", async () => {
  backend({ queries: {} });
  const opened = channels();
  const hook = await renderHook(useOrders, { enabled: false } as Props);
  await until(() => expect(hook.current().client.status).toBe("ready"));
  expect(opened).toHaveLength(0);
  expect(hook.current()).toMatchObject(idle);
  await hook.render({ enabled: true });
  expect(opened).toHaveLength(1);
  expect(hook.current().status).toBe("connecting");
  await hook.render({ enabled: false });
  expect(opened[0]!.closed).toBe(true);
  expect(hook.current()).toMatchObject(idle);
  await hook.render({});
  expect(opened).toHaveLength(2);
  expect(opened[1]!.closed).toBe(false);
  await hook.unmount();
  expect(opened[1]!.closed).toBe(true);
});

it("leaves one open subscription in strict mode and none when turned off", async () => {
  backend({ queries: {} });
  const opened = channels();
  const hook = await renderHook(useOrders, { enabled: true } as Props, { strict: true });
  await until(() => expect(opened.filter(({ closed }) => !closed)).toHaveLength(1));
  await hook.render({ enabled: false });
  expect(opened.filter(({ closed }) => !closed)).toHaveLength(0);
  await hook.unmount();
});

it("stays idle when work of the closed subscription ends late", async () => {
  backend({ queries: {} });
  const opened = channels();
  const reread = Promise.withResolvers<void>();
  const hook = await renderHook(useOrders, { onCaughtUp: () => reread.promise } as Props);
  await until(() => expect(opened).toHaveLength(1));
  await opened[0]!.frame({ kind: "caught-up", checkpoint: checkpoint("1") });
  await hook.render({ enabled: false });
  await act(async () => reread.resolve());
  expect(hook.current()).toMatchObject(idle);
  expect(hook.current()).not.toHaveProperty("checkpoint");
  await hook.unmount();
});

it("cancels a connection that is still opening", async () => {
  const signals: AbortSignal[] = [];
  backend({
    queries: {},
    channel: (signal) => {
      signals.push(signal);
      return new Promise((_resolve, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
      );
    },
  });
  const hook = await renderHook(useOrders, {} as Props);
  await until(() => expect(signals).toHaveLength(1));
  await hook.render({ enabled: false });
  expect(signals[0]!.aborted).toBe(true);
  expect(hook.current().client.realtime.subscriptions.size).toBe(0);
  expect(hook.current().client.realtime.status).toBe("idle");
  await hook.unmount();
});

it("leaves no retry behind when a refused channel is turned off", async () => {
  vi.useFakeTimers();
  let opens = 0;
  backend({
    queries: {},
    channel: async () => {
      opens += 1;
      return new Response(null, { status: 403 });
    },
  });
  const hook = await renderHook(useOrders, {} as Props);
  await until(() => expect(hook.current().status).toBe("error"));
  expect(hook.current().error).toMatchObject({ status: 403 });
  await hook.render({ enabled: false });
  const before = opens;
  expect(vi.getTimerCount()).toBe(0);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(opens).toBe(before);
  expect(hook.current()).toMatchObject(idle);
  await hook.unmount();
});
