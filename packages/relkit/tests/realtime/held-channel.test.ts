/**
 * The events of a marked channel (Labs): an invocation holds all of a send as one, and after its
 * commit they leave some at a time, each user's in order, under one time limit. What fails or is
 * left then is one report, without a word of whom it was for.
 */
import { namedCause } from "../../src/contracts/named-cause.js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createHeldSends } from "../../src/database/held-sends.js";
import type { HeldSendOutcome, HeldSendReport } from "../../src/database/held-sends.types.js";
import { defineChannel } from "../../src/realtime/index.js";
import type { RealtimeDispatcher } from "../../src/realtime/dispatch.types.js";
import { createHoldingDispatcher, markHeldChannel } from "../../src/realtime/held-channel.js";
import { s } from "../../src/schema/index.js";

const channel = (id: string) =>
  defineChannel({ id, params: s.object({ userId: s.string() }), events: { told: s.number() } });
const inbox = markHeldChannel(channel("alerts.inbox"));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

type Trigger = RealtimeDispatcher["trigger"];

/** An invocation whose dispatcher runs `publish`, and the records its held sends leave. */
function invocationWith(publish: (user: string, event: number, signal?: AbortSignal) => object) {
  const outcomes: HeldSendOutcome[] = [];
  const reports: HeldSendReport[] = [];
  const held = createHeldSends((outcome) => outcomes.push(outcome));
  const trigger = (async ({ params, payload }, signal) =>
    publish((params as { userId: string }).userId, payload as number, signal)) as Trigger;
  const dispatcher = createHoldingDispatcher({ trigger } as RealtimeDispatcher, () => held);
  return {
    held,
    outcomes,
    reports,
    send: (userId: string, payload: number) =>
      dispatcher.trigger({ channel: inbox, params: { userId }, event: "told", payload } as never),
    flush: () => held.flush((report) => reports.push(report)),
  };
}
const users = (count: number) => Array.from({ length: count }, (_, index) => `user-${index}`);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("the events of 500 users leave together, as one held send", async () => {
  let [open, most] = [0, 0];
  const told: string[] = [];
  const { flush, outcomes, reports, send } = invocationWith(async (user) => {
    open += 1;
    most = Math.max(most, open);
    await pause(20);
    open -= 1;
    told.push(user);
    return {};
  });
  for (const user of users(500)) await send(user, 1);

  let done = false;
  const flushed = flush().then(() => (done = true));
  await vi.advanceTimersByTimeAsync(500);
  expect(done).toBe(true);
  await flushed;
  expect(new Set(told).size).toBe(500);
  expect(most).toBeGreaterThan(1);
  expect(most).toBeLessThanOrEqual(32);
  expect(outcomes).toMatchObject([{ kind: "publish", target: "alerts.inbox", outcome: "sent" }]);
  expect(reports).toEqual([]);
});

test("one user's events keep their order", async () => {
  const told: number[] = [];
  const { flush, send } = invocationWith(async (_user, event) => {
    await pause(10 - event);
    told.push(event);
    return {};
  });
  for (const event of [1, 2, 3, 4]) await send("ada", event);
  await Promise.all([flush(), vi.advanceTimersByTimeAsync(100)]);
  expect(told).toEqual([1, 2, 3, 4]);
});

test("a provider that never answers holds the response a few seconds, and is interrupted", async () => {
  const signals: (AbortSignal | undefined)[] = [];
  const { flush, outcomes, reports, send } = invocationWith((_user, _event, signal) => {
    signals.push(signal);
    return new Promise(() => {});
  });
  for (const user of users(100)) await send(user, 1);

  let done = false;
  const flushed = flush().then(() => (done = true));
  await vi.advanceTimersByTimeAsync(5_000);
  expect(done).toBe(true);
  await flushed;
  expect(signals).toHaveLength(32);
  expect(signals.every((signal) => signal?.aborted)).toBe(true);
  expect(outcomes).toMatchObject([{ outcome: "failed" }]);
  expect(reports).toMatchObject([{ code: "RELKIT_DB_HELD_SEND_FAILED" }]);
  expect(reports[0]!.cause.message).toBe("100 of 100 events were not sent.");
  expect(namedCause(reports[0]!.cause, "RELKIT_DB_HELD_SEND_FAILED").message).toBe(
    "100 of 100 events were not sent.",
  );
});

test("an event that fails stops no other, and the report names no user", async () => {
  const told: string[] = [];
  const { flush, reports, send } = invocationWith(async (user) => {
    if (user === "bo") throw new Error("refused bo");
    told.push(user);
    return {};
  });
  for (const user of ["ada", "bo", "cy"]) await send(user, 1);
  await flush();
  expect(told).toEqual(["ada", "cy"]);
  expect(reports).toHaveLength(1);
  expect(`${reports[0]!.message} ${reports[0]!.cause.message}`).not.toMatch(/ada|bo\b|cy/u);
  expect(reports[0]!.cause.message).toContain("An error of the kind Error was thrown.");
});

test("the application's own held sends stay apart, in their place", async () => {
  const order: string[] = [];
  const { flush, held, outcomes, send } = invocationWith(async (user) => {
    order.push(user);
    return {};
  });
  const own = (id: string) =>
    held.hold({ kind: "publish", id, target: id, send: async () => void order.push(id) });
  own("orders.placed");
  await send("ada", 1);
  await send("bo", 1);
  own("orders.billed");
  await send("cy", 1);
  await flush();
  expect(order).toEqual(["orders.placed", "ada", "bo", "orders.billed", "cy"]);
  expect(outcomes.map(({ target }) => target)).toEqual([
    "orders.placed",
    "alerts.inbox",
    "orders.billed",
    "alerts.inbox",
  ]);
});

test("a nested call's events join its caller's, and a rollback drops them in one record", async () => {
  const nested = invocationWith(async () => ({}));
  await nested.send("ada", 1);
  const caller = invocationWith(async () => ({}));
  await caller.send("bo", 1);
  for (const send of nested.held.take()) caller.held.hold(send);
  caller.held.drop();
  expect(caller.outcomes).toMatchObject([{ outcome: "dropped" }]);
});

test("outside an invocation an event leaves at once, under the same limit", async () => {
  const timeout = new AbortController();
  const limit = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
  const signals: (AbortSignal | undefined)[] = [];
  const trigger = (_request: unknown, signal?: AbortSignal) => void signals.push(signal);
  const dispatcher = createHoldingDispatcher({ trigger } as never, () => undefined);
  const request = { params: { userId: "ada" }, event: "told", payload: 1 };

  await dispatcher.trigger({ ...request, channel: inbox } as never);
  await dispatcher.trigger({ ...request, channel: channel("orders.packing") } as never);
  expect(limit).toHaveBeenCalledExactlyOnceWith(3_000);
  timeout.abort();
  expect(signals.map((signal) => signal?.aborted)).toEqual([true, undefined]);
  limit.mockRestore();
});
