/**
 * The table of outcomes of the notifications worker (Labs, design D8), row by row: what an answer of
 * the adapter makes of the delivery, of the device and of the connection.
 */
import { describe, expect, it } from "@effect/vitest";
import { Clock, Effect, Fiber, Queue } from "effect";
import { TestClock } from "effect/testing";
import type { PushResult } from "../../src/notifications/provider.types.js";
import {
  addDelivery,
  addDevice,
  DAY,
  deliveryOf,
  fakeConnection,
  HERALD,
  messageOf,
  MINUTE,
  NOW,
  openTables,
  PRIVATE,
  SECOND,
  withLog,
  workerOf,
} from "./worker-fixture.js";

/** Delivers one push to a device through an adapter that gives this answer. */
const deliverWith = Effect.fn("deliverWith")(function* (
  answer: Parameters<typeof fakeConnection>[0],
) {
  const tables = yield* openTables;
  const device = yield* addDevice(tables);
  const row = yield* addDelivery(tables, { deviceId: device.id });
  const { connection, calls, made } = yield* fakeConnection(answer);
  const worker = yield* workerOf(tables, connection);
  const devices = Effect.promise(() => tables.devices.count());
  return { tables, device, row, worker, calls, made, devices, stored: deliveryOf(tables, row) };
});

describe("the outcomes of a call", () => {
  it.effect("accepted: sent, with the provider's ID and without the text", () =>
    Effect.gen(function* () {
      const run = yield* deliverWith(() => ({ status: "accepted", id: "message-1" }));
      yield* run.worker.drain;
      expect(yield* run.stored).toMatchObject({
        state: "sent",
        providerId: "message-1",
        attempts: 1,
        message: null,
        leaseOwner: null,
        leaseUntil: null,
        lastError: null,
        finishedAt: new Date(NOW),
      });
      const [{ push, context }] = run.made as [(typeof run.made)[number]];
      expect(push.message).toEqual({ ...messageOf(), id: run.row.id, ttlSeconds: DAY / SECOND });
      expect(push.target).toEqual({
        kind: "device",
        platform: "web",
        address: { kind: "token", token: PRIVATE.token },
      });
      expect(context).toMatchObject({ entry: "default", idempotencyKey: run.row.id });
    }),
  );

  it.effect("gone: skipped, and the device is removed", () =>
    Effect.gen(function* () {
      const run = yield* deliverWith(() => ({ status: "gone", reason: "UNREGISTERED" }));
      yield* run.worker.drain;
      expect(yield* run.stored).toMatchObject({ state: "skipped", lastError: "UNREGISTERED" });
      expect(yield* run.devices).toBe(0);
    }),
  );

  it.effect("gone: a device that registered a new address during the call stays", () =>
    Effect.gen(function* () {
      const answer = Promise.withResolvers<PushResult>();
      const run = yield* deliverWith(() => answer.promise);
      const drained = yield* Effect.forkChild(run.worker.drain);
      yield* Queue.take(run.calls);
      yield* Effect.promise(() =>
        run.tables.devices.update({ where: { id: run.device.id }, data: { addressHash: "new" } }),
      );
      answer.resolve({ status: "gone", reason: "UNREGISTERED" });
      yield* Fiber.join(drained);
      expect(yield* run.stored).toMatchObject({ state: "skipped" });
      expect(yield* run.devices).toBe(1);
    }),
  );

  it.effect("retry: waits longer each time and has failed after six calls", () =>
    Effect.gen(function* () {
      const run = yield* deliverWith(() => ({ status: "retry", reason: "503" }));
      for (const wait of [10 * SECOND, MINUTE, 5 * MINUTE, 30 * MINUTE, 120 * MINUTE]) {
        yield* run.worker.drain;
        const { nextAt, attempts, state, lastError } = yield* run.stored;
        const now = yield* Clock.currentTimeMillis;
        expect({ state, attempts, lastError }).toEqual({
          state: "pending",
          attempts: run.made.length,
          lastError: "503",
        });
        expect(nextAt.getTime() - now).toBeGreaterThanOrEqual(wait);
        expect(nextAt.getTime() - now).toBeLessThanOrEqual(wait * 1.2);

        yield* TestClock.adjust(wait - 1);
        yield* run.worker.drain;
        expect(run.made).toHaveLength(attempts);
        yield* TestClock.setTime(nextAt.getTime());
      }
      yield* run.worker.drain;
      expect(run.made).toHaveLength(6);
      expect(yield* run.stored).toMatchObject({ state: "failed", attempts: 6, message: null });
    }),
  );

  it.effect("retry: never before the time the provider asks for", () =>
    Effect.gen(function* () {
      const run = yield* deliverWith(() => ({
        status: "retry",
        reason: "429",
        retryAfterMs: 2 * MINUTE,
      }));
      yield* run.worker.drain;
      expect((yield* run.stored).nextAt).toEqual(new Date(NOW + 2 * MINUTE));
    }),
  );

  it.effect.each([
    ["throws", () => Promise.reject(new Error(`Bad request: ${PRIVATE.token}`))],
    [
      "throws before it returns a promise",
      () => {
        throw new TypeError(PRIVATE.token);
      },
    ],
    ["answers nothing", () => undefined as never],
    ["answers a status RelKit does not know", () => ({ status: "ok" }) as never],
    ["asks for no time at all", () => ({ status: "retry", retryAfterMs: Number.NaN }) as never],
  ] as const)("an adapter that %s counts as retry", ([, answer]) =>
    Effect.gen(function* () {
      const run = yield* deliverWith(answer);
      yield* run.worker.drain;
      const { state, attempts, nextAt, lastError } = yield* run.stored;
      expect({ state, attempts }).toEqual({ state: "pending", attempts: 1 });
      expect(nextAt.getTime()).toBeLessThanOrEqual(NOW + 12 * SECOND);
      expect(lastError).not.toContain(PRIVATE.token);
    }),
  );

  it.effect("a call without an answer is aborted after 30 seconds and counts as retry", () =>
    Effect.gen(function* () {
      const run = yield* deliverWith(() => new Promise(() => {}));
      const drained = yield* Effect.forkChild(run.worker.drain);
      const { context } = yield* Queue.take(run.calls);
      yield* TestClock.adjust(29 * SECOND);
      expect(context.signal.aborted).toBe(false);
      yield* TestClock.adjust(SECOND);
      yield* Fiber.join(drained);
      expect(context.signal.aborted).toBe(true);
      expect(yield* run.stored).toMatchObject({ state: "pending", attempts: 1 });
    }),
  );

  it.effect("refused for the message: failed at once, and the device stays", () =>
    Effect.gen(function* () {
      const reason = `Bad token ${PRIVATE.token} of ${PRIVATE.user}`;
      const run = yield* deliverWith(() => ({ status: "refused", scope: "message", reason }));
      yield* run.worker.drain;
      expect(yield* run.stored).toMatchObject({
        state: "failed",
        attempts: 1,
        lastError: "Bad token [removed] of [removed]",
      });
      expect(yield* run.devices).toBe(1);
    }),
  );

  it.effect("refused: the reason keeps no part of the message, whatever field had it", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const fields = {
        imageUrl: "https://cdn.example/face-of-ada.png",
        collapseKey: "parcel-of-ada",
        provider: { android: { ticker: "ticker-for-ada" }, extras: ["extra-for-ada", 20251224] },
      };
      const target = { kind: "audience", audience: { provider: { tags: ["segment-of-ada"] } } };
      const row = yield* addDelivery(tables, {
        userId: "",
        message: messageOf("plain", fields),
        target: target as never,
      });
      const { connection } = yield* fakeConnection(({ push }) => ({
        status: "refused",
        scope: "message",
        reason: `Bad: ${push.message.imageUrl}, ${push.message.collapseKey}, ${JSON.stringify([push.message.provider, push.target])}`,
      }));
      yield* (yield* workerOf(tables, connection)).drain;
      const { lastError } = yield* deliveryOf(tables, row);
      expect(lastError).toContain("Bad: [removed], [removed], ");
      expect(lastError).not.toContain("ada");
      expect(lastError).not.toContain("20251224");
    }),
  );

  it.effect("refused for the connection: it rests five minutes and loses nothing", () =>
    withLog((lines) =>
      Effect.gen(function* () {
        let key = "wrong";
        const run = yield* deliverWith(() =>
          key === "wrong"
            ? { status: "refused", scope: "connection", reason: `401 for ${PRIVATE.token}` }
            : { status: "accepted" },
        );
        for (let more = 0; more < 40; more += 1)
          yield* addDelivery(run.tables, { deviceId: run.device.id });
        const states = Effect.promise(() =>
          run.tables.deliveries.count({ where: { state: "pending", attempts: 0 } }),
        );

        yield* run.worker.drain;
        expect(run.made.length).toBeLessThanOrEqual(10);
        expect(yield* states).toBe(41);
        expect(yield* run.devices).toBe(1);
        expect(lines).toHaveLength(1);
        expect(lines[0]).toContain("RELKIT_NOTIFICATION_CONNECTION_REFUSED");
        expect(lines[0]).toContain("providers.push.default");
        expect(lines[0]).not.toContain(PRIVATE.token);

        const before = run.made.length;
        yield* TestClock.adjust(5 * MINUTE - 1);
        yield* run.worker.drain;
        expect(run.made).toHaveLength(before);
        key = "right";
        yield* TestClock.adjust(1);
        yield* run.worker.drain;
        expect(yield* run.stored).toMatchObject({ state: "sent", attempts: 1 });
        expect(yield* states).toBe(0);
      }),
    ),
  );

  it.effect("a provider that holds the devices gets the user, and gone removes nothing", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addDevice(tables);
      const row = yield* addDelivery(tables, { connection: "users" });
      const { connection, made } = yield* fakeConnection(
        () => ({ status: "gone", reason: "Nobody subscribed." }),
        { key: "users", entry: HERALD },
      );
      yield* (yield* workerOf(tables, connection)).drain;
      expect(made[0]!.push.target).toEqual({ kind: "user", userId: PRIVATE.user });
      expect(yield* deliveryOf(tables, row)).toMatchObject({ state: "skipped" });
      expect(yield* Effect.promise(() => tables.devices.count())).toBe(1);
    }),
  );
});
