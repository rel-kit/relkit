/**
 * The loop of the notifications worker (Labs, design D8): claims and leases, ten calls at a time,
 * the wake-up after a send, a database that is away, and a stop during a call.
 */
import { describe, expect, it } from "@effect/vitest";
import { Clock, Deferred, Effect, Fiber, Queue } from "effect";
import { TestClock } from "effect/testing";
import type { PushResult } from "../../src/notifications/provider.types.js";
import type { ServiceTables } from "../../src/notifications/service/context.js";
import type { PushConnection } from "../../src/notifications/worker/delivery.types.js";
import { runNotificationsWorker } from "../../src/notifications/worker/notifications-worker.js";
import {
  addDelivery,
  addDevice,
  addMembership,
  clockUntil,
  deliveryOf,
  fakeConnection,
  MINUTE,
  NOW,
  openTables,
  PROPS,
  quiet,
  SECOND,
  until,
  withLog,
  workerOf,
} from "./worker-fixture.js";

/** Adds waiting pushes to one device. */
const addPushes = Effect.fn("addPushes")(function* (tables: ServiceTables, count: number) {
  const device = yield* addDevice(tables);
  return yield* Effect.forEach(Array.from({ length: count }), () =>
    addDelivery(tables, { deviceId: device.id }),
  );
});

/** Runs the whole worker in the background; `stop` ends it as a server does. */
const running = Effect.fn("running")(function* (
  tables: ServiceTables,
  connections: readonly PushConnection[],
) {
  const stop = yield* Deferred.make<void>();
  const wakeable = yield* Deferred.make<() => void>();
  const fiber = yield* Effect.forkChild(
    quiet(
      runNotificationsWorker({
        tables,
        props: PROPS,
        connections,
        stopped: Deferred.await(stop),
        onWake: (wake) => void Deferred.doneUnsafe(wakeable, Effect.succeed(wake)),
      }),
    ),
  );
  return { fiber, stop: Deferred.succeed(stop, undefined), wake: yield* Deferred.await(wakeable) };
});

const countOf = (tables: ServiceTables, state: "pending" | "sending" | "sent") =>
  Effect.promise(() => tables.deliveries.count({ where: { state } }));

it.effect("the calls of a changed group leave without waiting for the next look", () =>
  Effect.gen(function* () {
    const tables = yield* openTables;
    yield* addMembership(tables, "depot");
    yield* addDevice(tables);
    yield* addDelivery(tables, {
      kind: "join",
      target: { step: "user", group: "depot", members: [] } as never,
      message: null,
      expiresAt: null,
    });
    const joined = yield* Deferred.make<void>();
    const { connection } = yield* fakeConnection(undefined, {
      sync: async () => {
        Deferred.doneUnsafe(joined, Effect.void);
        return { status: "accepted" };
      },
    });
    // The calls are written only after the worker has looked again and found nothing.
    const slow = {
      ...tables,
      transaction: async (run: (inner: ServiceTables) => Promise<unknown>) => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return tables.transaction((inner) => run(inner as ServiceTables));
      },
    } as ServiceTables;
    const worker = yield* running(slow, [connection]);
    yield* Deferred.await(joined);
    yield* worker.stop;
    yield* Fiber.join(worker.fiber);
    // The clock never moved.
    expect(yield* Clock.currentTimeMillis).toBe(NOW);
  }),
);

describe("the claim of a delivery", () => {
  it.effect("two workers send each delivery once", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addPushes(tables, 250);
      const first = yield* fakeConnection();
      const second = yield* fakeConnection();
      const workers = [
        yield* workerOf(tables, first.connection),
        yield* workerOf(tables, second.connection),
      ];
      yield* Effect.forEach(workers, ({ drain }) => drain, { concurrency: 2 });
      const keys = [...first.made, ...second.made].map(({ context }) => context.idempotencyKey);
      expect(keys).toHaveLength(250);
      expect(new Set(keys).size).toBe(250);
      expect(yield* countOf(tables, "sent")).toBe(250);
    }),
  );

  it.effect("takes a delivery of a dead worker when its lease has ended, not before", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const device = yield* addDevice(tables);
      const row = yield* addDelivery(tables, {
        deviceId: device.id,
        state: "sending",
        attempts: 1,
        leaseOwner: "dead",
        leaseUntil: new Date(NOW + MINUTE),
      });
      const { connection, made } = yield* fakeConnection();
      const worker = yield* workerOf(tables, connection);
      yield* TestClock.adjust(MINUTE - 1);
      yield* worker.drain;
      expect(made).toHaveLength(0);
      yield* TestClock.adjust(1);
      yield* worker.drain;
      expect(made).toHaveLength(1);
      expect(yield* deliveryOf(tables, row)).toMatchObject({ state: "sent", attempts: 2 });
    }),
  );

  it.effect("fails a delivery whose six calls each ended with the process", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const device = yield* addDevice(tables);
      const row = yield* addDelivery(tables, {
        deviceId: device.id,
        state: "sending",
        attempts: 6,
        leaseOwner: "dead",
        leaseUntil: new Date(NOW),
      });
      const { connection, made } = yield* fakeConnection();
      yield* (yield* workerOf(tables, connection)).drain;
      expect(made).toHaveLength(0);
      expect(yield* deliveryOf(tables, row)).toMatchObject({ state: "failed" });
    }),
  );

  it.effect("an answer that comes after another worker took the delivery changes nothing", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const [row] = yield* addPushes(tables, 1);
      const answer = Promise.withResolvers<PushResult>();
      const { connection, calls } = yield* fakeConnection(() => answer.promise);
      const worker = yield* workerOf(tables, connection);
      const drained = yield* Effect.forkChild(worker.drain);
      yield* Queue.take(calls);
      const taken = { leaseOwner: "another", leaseUntil: new Date(NOW + 2 * MINUTE), attempts: 2 };
      yield* Effect.promise(() =>
        tables.deliveries.update({ where: { id: row!.id }, data: taken }),
      );
      answer.resolve({ status: "refused", scope: "message", reason: "late" });
      yield* Fiber.join(drained);
      expect(yield* deliveryOf(tables, row!)).toMatchObject({ ...taken, state: "sending" });
    }),
  );

  it.effect("leaves the rows of other entries", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addDelivery(tables, { connection: "removed" });
      const { connection, made } = yield* fakeConnection();
      yield* (yield* workerOf(tables, connection)).drain;
      expect(made).toHaveLength(0);
      expect(yield* countOf(tables, "pending")).toBe(1);
    }),
  );
});

describe("the running worker", () => {
  it.effect("makes ten calls at a time for each connection and claims no more", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addPushes(tables, 25);
      const device = yield* addDevice(tables);
      yield* addDelivery(tables, { deviceId: device.id, connection: "other" });
      const answer = Promise.withResolvers<PushResult>();
      const slow = yield* fakeConnection(() => answer.promise);
      const other = yield* fakeConnection(undefined, { key: "other" });
      const { fiber, stop } = yield* running(tables, [slow.connection, other.connection]);
      yield* Queue.takeN(slow.calls, 10);
      yield* Queue.take(other.calls);
      yield* until(Effect.map(countOf(tables, "sent"), (sent) => sent === 1));
      expect(slow.made).toHaveLength(10);
      expect(yield* countOf(tables, "sending")).toBe(10);
      yield* stop;
      answer.resolve({ status: "accepted" });
      yield* Fiber.join(fiber);
    }),
  );

  it.effect("finds a push within a second, and at once when it is woken", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const device = yield* addDevice(tables);
      const { connection, calls, made } = yield* fakeConnection();
      const { wake } = yield* running(tables, [connection]);
      const polled = yield* addDelivery(tables, { deviceId: device.id });
      const call = yield* clockUntil(Queue.take(calls));
      expect(yield* Clock.currentTimeMillis).toBeLessThanOrEqual(NOW + SECOND);
      expect(call.context.idempotencyKey).toBe(polled.id);

      const woken = yield* addDelivery(tables, { deviceId: device.id });
      wake();
      expect((yield* Queue.take(calls)).context.idempotencyKey).toBe(woken.id);
      expect(made).toHaveLength(2);
    }),
  );

  it.effect("a stop during a call claims nothing more and waits for the call", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addPushes(tables, 12);
      const answer = Promise.withResolvers<PushResult>();
      const { connection, calls, made } = yield* fakeConnection(() => answer.promise);
      const { fiber, stop } = yield* running(tables, [connection]);
      const { context } = yield* Queue.take(calls);
      yield* Queue.takeN(calls, 9);
      yield* stop;
      yield* Effect.yieldNow;
      expect(fiber.pollUnsafe()).toBeUndefined();
      expect(context.signal.aborted).toBe(false);
      answer.resolve({ status: "accepted" });
      yield* Fiber.join(fiber);
      expect(made).toHaveLength(10);
      expect(yield* countOf(tables, "sent")).toBe(10);
      expect(yield* countOf(tables, "pending")).toBe(2);
    }),
  );

  it.effect("waits for a database that is away, says it once and goes on", () =>
    withLog((lines) =>
      Effect.gen(function* () {
        const tables = yield* openTables;
        yield* addPushes(tables, 1);
        const failures = yield* Queue.unbounded<void>();
        let away = true;
        const deliveries: ServiceTables["deliveries"] = {
          ...tables.deliveries,
          findMany: ((options: never) => {
            if (!away) return tables.deliveries.findMany(options);
            Queue.offerUnsafe(failures, undefined);
            return Promise.reject(new Error("connect ECONNREFUSED with the statement"));
          }) as never,
        };
        const { connection, calls } = yield* fakeConnection();
        const worker = yield* workerOf({ ...tables, deliveries }, connection);
        yield* Effect.forkChild(worker.run);
        yield* Queue.take(failures);
        for (const wait of [1, 2, 4, 8, 16, 30, 30]) {
          const failed = yield* Clock.currentTimeMillis;
          yield* clockUntil(Queue.take(failures));
          expect((yield* Clock.currentTimeMillis) - failed).toBe(wait * SECOND);
        }
        expect(lines).toHaveLength(1);
        expect(lines[0]).not.toContain("ECONNREFUSED");
        away = false;
        yield* clockUntil(Queue.take(calls));
      }),
    ),
  );
});
