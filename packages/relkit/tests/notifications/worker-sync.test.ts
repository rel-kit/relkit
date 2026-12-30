/**
 * The calls that carry a group, a removed user and a cancelled message to a provider (Labs, design
 * D23 and D26): the tables are read right before each, and two about one member never overlap.
 */
import { describe, expect, it } from "@effect/vitest";
import { Effect, Fiber, Queue } from "effect";
import type { PushChange, PushResult } from "../../src/notifications/provider.types.js";
import type { ServiceTables } from "../../src/notifications/service/context.js";
import type { SyncTarget } from "../../src/notifications/service/sync-target.js";
import type { PushConnection } from "../../src/notifications/worker/delivery.types.js";
import {
  addDelivery,
  addDevice,
  addMembership,
  BEACON,
  clockUntil,
  deliveryOf,
  fakeConnection,
  HERALD,
  NOW,
  openTables,
  PRIVATE,
  settle,
  withLog,
  workerOf,
} from "./worker-fixture.js";

const HASH = "hash-of-the-browser";
const DEVICE = {
  kind: "device",
  platform: "web",
  address: { kind: "token", token: PRIVATE.token },
} as const;
const STORED = { ...DEVICE, addressHash: HASH };
const USER = { kind: "user", userId: PRIVATE.user } as const;

const member = (stored: typeof STORED | typeof USER = STORED): SyncTarget => ({
  step: "member",
  group: "depot",
  member: stored,
});
const addCall = (
  tables: ServiceTables,
  kind: "join" | "leave" | "forget" | "cancel",
  target: SyncTarget,
  given: object = {},
) =>
  addDelivery(tables, {
    kind,
    target: { ...target } as never,
    message: null,
    expiresAt: null,
    ...given,
  });
const rowsOf = (tables: ServiceTables) =>
  Effect.promise(() => tables.deliveries.findMany({ orderBy: { id: "asc" } }));

/** A row whose worker died during the call, once its lease has ended. */
const LEFT_BEHIND = {
  state: "sending",
  attempts: 1,
  leaseOwner: "worker-that-died",
  leaseUntil: new Date(NOW - 1),
} as const;

/** The tables as an instance sees them that looked for lost rows before the lease ended. */
const lookedEarlier = (tables: ServiceTables) => {
  const findMany: ServiceTables["deliveries"]["findMany"] = async (options) =>
    options?.where !== undefined && "leaseUntil" in options.where
      ? ([] as never)
      : tables.deliveries.findMany(options);
  return { ...tables, deliveries: { ...tables.deliveries, findMany } } as ServiceTables;
};

/** Moves the clock until a call has ended. */
const ended = (tables: ServiceTables, row: { readonly id: string }) =>
  clockUntil(
    settle.pipe(
      Effect.andThen(deliveryOf(tables, row)),
      Effect.repeat({ while: ({ finishedAt }) => finishedAt === null }),
    ),
  );

/** A connection that records the changes and the cancellations it gets. */
const syncing = Effect.fn("syncing")(function* (
  answer: (call: PushChange | string) => PushResult | Promise<PushResult> = () => ({
    status: "accepted",
  }),
  given: Partial<PushConnection> = {},
) {
  const asked = yield* Queue.unbounded<PushChange | string>();
  const synced: (PushChange | string)[] = [];
  const take = async (call: PushChange | string) => {
    synced.push(call);
    Queue.offerUnsafe(asked, call);
    return answer(call);
  };
  const { connection, made } = yield* fakeConnection(undefined, {
    sync: take,
    cancel: take,
    ...given,
  });
  return { connection, synced, asked, made };
});

describe("a change of a group", () => {
  it.effect("is worked out again after a deadlock, and not when its lease has ended", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addMembership(tables, "depot");
      yield* addDevice(tables, { addressHash: HASH });
      yield* addCall(tables, "join", { step: "user", group: "depot", members: [STORED] });
      let failures = 1;
      const deadlocking = {
        ...tables,
        transaction: (run: (inner: ServiceTables) => Promise<unknown>) => {
          failures -= 1;
          if (failures >= 0) return Promise.reject(new Error("Deadlock found"));
          return tables.transaction((inner) => run(inner as ServiceTables));
        },
      } as ServiceTables;
      const { connection, synced } = yield* syncing();
      const { drain } = yield* workerOf(deadlocking, connection);
      yield* clockUntil(Effect.orDie(drain));
      yield* drain;
      expect(synced).toEqual([{ kind: "join", group: "depot", member: DEVICE }]);
    }),
  );

  it.effect("reaches the devices it saw and the ones that came while it ran", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addMembership(tables, "depot");
      yield* addDevice(tables, { addressHash: HASH });
      yield* addDevice(tables, { addressHash: "later", address: "token-later" });
      // One of an adapter the entry does not send through.
      yield* addDevice(tables, { addressHash: "other", adapter: "other" });
      yield* addCall(tables, "join", { step: "user", group: "depot", members: [STORED] });
      const { connection, synced } = yield* syncing();
      yield* (yield* workerOf(tables, connection)).drain;

      const later = { ...DEVICE, address: { kind: "token", token: "token-later" } };
      expect(synced).toHaveLength(2);
      expect(synced).toEqual(
        expect.arrayContaining([
          { kind: "join", group: "depot", member: DEVICE },
          { kind: "join", group: "depot", member: later },
        ]),
      );
      const rows = yield* rowsOf(tables);
      expect(rows.map(({ state, target }) => [state, target])).toEqual([
        ["sent", null],
        ["sent", null],
      ]);
    }),
  );

  it.effect("a new device joins every group its user is in by now", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addMembership(tables, "depot");
      yield* addMembership(tables, "night");
      yield* addDevice(tables, { addressHash: HASH });
      yield* addCall(tables, "join", { step: "device", member: STORED, groups: [] });
      const { connection, synced } = yield* syncing();
      yield* (yield* workerOf(tables, connection)).drain;
      expect(synced.map((call) => (call as { group: string }).group).sort()).toEqual([
        "depot",
        "night",
      ]);
    }),
  );

  it.effect("an add and a remove before the worker ran leave the member out", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addDevice(tables, { addressHash: HASH });
      const join = yield* addCall(tables, "join", member());
      const leave = yield* addCall(tables, "leave", member());
      const { connection, synced } = yield* syncing();
      const running = yield* Effect.forkChild((yield* workerOf(tables, connection)).run);
      yield* ended(tables, join);
      yield* ended(tables, leave);
      yield* Fiber.interrupt(running);
      expect(synced).toEqual([{ kind: "leave", group: "depot", member: DEVICE }]);
      expect(yield* deliveryOf(tables, join)).toMatchObject({ state: "skipped", target: null });
    }),
  );

  it.effect("a leave that comes after a newer join is not made", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addMembership(tables, "depot");
      yield* addDevice(tables, { addressHash: HASH });
      const leave = yield* addCall(tables, "leave", member());
      const { connection, synced } = yield* syncing();
      yield* (yield* workerOf(tables, connection)).drain;
      expect(synced).toEqual([]);
      expect(yield* deliveryOf(tables, leave)).toMatchObject({ state: "skipped" });
    }),
  );

  it.effect("an address that belongs to another user by now does not join for the first", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addMembership(tables, "depot");
      yield* addDevice(tables, { addressHash: HASH, userId: "next-user" });
      yield* addCall(tables, "join", member());
      const { connection, synced } = yield* syncing();
      yield* (yield* workerOf(tables, connection)).drain;
      expect(synced).toEqual([]);
    }),
  );

  it.effect("a leave waits for the join of the same member that runs", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addMembership(tables, "depot");
      yield* addDevice(tables, { addressHash: HASH });
      yield* addCall(tables, "join", member());
      const answer = Promise.withResolvers<PushResult>();
      const { connection, synced, asked } = yield* syncing((call) =>
        (call as PushChange).kind === "join" ? answer.promise : { status: "accepted" },
      );
      const running = yield* Effect.forkChild((yield* workerOf(tables, connection)).run);
      yield* Queue.take(asked);
      yield* Effect.promise(() => tables.memberships.deleteMany({ where: { group: "depot" } }));
      const leave = yield* addCall(tables, "leave", member());
      const other = yield* addCall(tables, "leave", { ...member(), group: "night" } as SyncTarget);
      yield* ended(tables, other);
      expect(synced.map((call) => (call as { group: string }).group)).toEqual(["depot", "night"]);
      expect((yield* deliveryOf(tables, leave)).state).not.toBe("sent");

      answer.resolve({ status: "accepted" });
      yield* ended(tables, leave);
      // A wait is no attempt.
      expect(yield* deliveryOf(tables, leave)).toMatchObject({ attempts: 1 });
      expect(synced.at(-1)).toMatchObject({ kind: "leave", group: "depot" });
      yield* Fiber.interrupt(running);
    }),
  );

  it.effect(
    "a join does not wait for a leave whose worker has died, which then changes nothing",
    () =>
      Effect.gen(function* () {
        const tables = yield* openTables;
        yield* addMembership(tables, "depot");
        yield* addDevice(tables, { addressHash: HASH });
        const leave = yield* addCall(tables, "leave", member(), LEFT_BEHIND);
        yield* addCall(tables, "join", member());
        const { connection, synced } = yield* syncing();
        yield* (yield* workerOf(lookedEarlier(tables), connection)).drain;
        expect(synced).toEqual([{ kind: "join", group: "depot", member: DEVICE }]);
        yield* (yield* workerOf(tables, connection)).drain;
        expect(yield* deliveryOf(tables, leave)).toMatchObject({ state: "skipped" });
        expect(synced).toHaveLength(1);
      }),
  );

  it.effect("an address the provider no longer knows takes the device with it", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addMembership(tables, "depot");
      yield* addDevice(tables, { addressHash: HASH });
      const join = yield* addCall(tables, "join", member());
      const { connection } = yield* syncing(() => ({ status: "gone", reason: "UNREGISTERED" }));
      yield* (yield* workerOf(tables, connection)).drain;
      expect(yield* deliveryOf(tables, join)).toMatchObject({ state: "skipped" });
      expect(yield* Effect.promise(() => tables.devices.count())).toBe(0);
    }),
  );

  it.effect("one that is refused is logged with its group and without the address", () =>
    withLog((lines) =>
      Effect.gen(function* () {
        const tables = yield* openTables;
        const byDevice = `No permission for ${PRIVATE.token} of ${PRIVATE.user}`;
        const byUser = `No permission for /users/${encodeURIComponent(PRIVATE.user)}`;
        yield* addCall(tables, "leave", member());
        yield* addCall(tables, "leave", member(USER as never), { connection: "users" });
        for (const [reason, given] of [
          [byDevice, {}],
          [byUser, { key: "users", entry: HERALD }],
        ] as const) {
          const { connection } = yield* syncing(
            () => ({ status: "refused", scope: "message", reason }),
            given,
          );
          yield* (yield* workerOf(tables, connection)).drain;
        }
        const log = lines.join("\n");
        expect(log.match(/A leave of the group depot/gu)).toHaveLength(2);
        expect(log).toContain("RELKIT_NOTIFICATION_SYNC_FAILED");
        expect(log).toContain("No permission for [removed] of [removed]");
        expect(log).toContain("/users/[removed]");
        expect(log).not.toContain(PRIVATE.token);
        expect(log).not.toContain(PRIVATE.user);
      }),
    ),
  );

  it.effect("no call leaves for relkit dev, nor for an adapter without groups", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const plain = { ...BEACON, behavior: { targets: "device", addresses: ["token"] } } as const;
      for (const given of [{ outbox: true }, { entry: plain }]) {
        const leave = yield* addCall(tables, "leave", member());
        const { connection, synced } = yield* syncing(undefined, given);
        yield* (yield* workerOf(tables, connection)).drain;
        expect(synced).toEqual([]);
        expect(yield* deliveryOf(tables, leave)).toMatchObject({ state: "skipped" });
      }
    }),
  );
});

describe("a removed user", () => {
  const users = { key: "users", entry: HERALD };

  it.effect("a row goes when the provider took it, and stays when it did not", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const forget = { step: "forget", userId: PRIVATE.user, erase: true } as const;
      yield* addCall(tables, "forget", forget, { connection: "users" });
      const { connection, synced } = yield* syncing(undefined, users);
      yield* (yield* workerOf(tables, connection)).drain;
      expect(synced).toEqual([{ kind: "forget", userId: PRIVATE.user }]);
      expect(yield* rowsOf(tables)).toEqual([]);

      yield* addCall(tables, "forget", forget, { connection: "users" });
      const refusing = yield* syncing(
        () => ({ status: "refused", scope: "message", reason: "No." }),
        users,
      );
      yield* (yield* workerOf(tables, refusing.connection)).drain;
      expect(yield* rowsOf(tables)).toMatchObject([{ state: "failed", target: null }]);
    }),
  );

  it.effect("is forgotten after the call about the user that runs, not beside it", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addMembership(tables, "depot");
      yield* addCall(tables, "join", member(USER as never), { connection: "users" });
      const answer = Promise.withResolvers<PushResult>();
      const { connection, synced, asked } = yield* syncing(
        (call) => ((call as PushChange).kind === "join" ? answer.promise : { status: "accepted" }),
        users,
      );
      const running = yield* Effect.forkChild((yield* workerOf(tables, connection)).run);
      yield* Queue.take(asked);
      const target = { step: "forget", userId: PRIVATE.user } as const;
      const forget = yield* addCall(tables, "forget", target, { connection: "users" });
      yield* clockUntil(
        settle.pipe(
          Effect.andThen(deliveryOf(tables, forget)),
          Effect.repeat({ while: ({ nextAt }) => nextAt!.getTime() === NOW }),
        ),
      );
      expect(synced).toHaveLength(1);

      answer.resolve({ status: "accepted" });
      yield* ended(tables, forget);
      expect(synced.at(-1)).toEqual({ kind: "forget", userId: PRIVATE.user });
      yield* Fiber.interrupt(running);
    }),
  );

  it.effect("a join of the user waits until the provider has forgotten", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addMembership(tables, "depot");
      yield* addCall(
        tables,
        "forget",
        { step: "forget", userId: PRIVATE.user },
        { connection: "users", nextAt: new Date(NOW + 60_000) },
      );
      const join = yield* addCall(tables, "join", member(USER as never), { connection: "users" });
      const { connection, synced } = yield* syncing(undefined, users);
      yield* (yield* workerOf(tables, connection)).drain;
      expect(synced).toEqual([]);
      const waiting = yield* deliveryOf(tables, join);
      expect(waiting).toMatchObject({ state: "pending", attempts: 0 });
      // It does not look again before the provider is asked to forget.
      expect(waiting.nextAt.getTime()).toBeGreaterThanOrEqual(NOW + 60_500);
      expect(waiting.nextAt.getTime()).toBeLessThanOrEqual(NOW + 61_000);
    }),
  );

  it.effect("a join of the user waits for a forget whose worker has died", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addMembership(tables, "depot");
      const forget = yield* addCall(
        tables,
        "forget",
        { step: "forget", userId: PRIVATE.user },
        { connection: "users", ...LEFT_BEHIND },
      );
      const join = yield* addCall(tables, "join", member(USER as never), { connection: "users" });
      const { connection, synced } = yield* syncing(undefined, users);
      yield* (yield* workerOf(lookedEarlier(tables), connection)).drain;
      expect(synced).toEqual([]);
      expect(yield* deliveryOf(tables, join)).toMatchObject({ state: "pending", attempts: 0 });

      const running = yield* Effect.forkChild((yield* workerOf(tables, connection)).run);
      yield* ended(tables, forget);
      yield* ended(tables, join);
      yield* Fiber.interrupt(running);
      expect(synced.map((call) => (call as PushChange).kind)).toEqual(["forget", "join"]);
    }),
  );

  it.effect(
    "a join older than the forget waits for it too, and goes back when it does not end",
    () =>
      Effect.gen(function* () {
        const tables = yield* openTables;
        yield* addMembership(tables, "depot");
        const join = yield* addCall(tables, "join", member(USER as never), { connection: "users" });
        const forget = yield* addCall(
          tables,
          "forget",
          { step: "forget", userId: PRIVATE.user },
          { connection: "users", ...LEFT_BEHIND },
        );
        const { connection, synced } = yield* syncing(undefined, users);
        yield* clockUntil(
          Effect.orDie((yield* workerOf(lookedEarlier(tables), connection)).drain),
          100,
        );
        expect(synced).toEqual([]);
        expect(yield* deliveryOf(tables, join)).toMatchObject({ state: "pending", attempts: 0 });

        const running = yield* Effect.forkChild((yield* workerOf(tables, connection)).run);
        yield* ended(tables, forget);
        yield* ended(tables, join);
        yield* Fiber.interrupt(running);
        expect(synced.map((call) => (call as PushChange).kind)).toEqual(["forget", "join"]);
      }),
  );

  it.effect("the calls of a change whose user is removed while it is read name no user", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const target = { step: "user", group: "depot", members: [STORED] } as const;
      const row = yield* addCall(tables, "leave", target);
      const read = tables.devices.findMany.bind(tables.devices);
      const removing = {
        ...tables,
        devices: {
          ...tables.devices,
          findMany: async (options: never) => {
            await tables.deliveries.updateMany({ where: { id: row.id }, data: { userId: "" } });
            return read(options);
          },
        },
      } as unknown as ServiceTables;
      const { connection } = yield* syncing();
      yield* (yield* workerOf(removing, connection)).drain;
      expect(yield* rowsOf(tables)).toMatchObject([{ id: row.id, userId: "" }]);
    }),
  );
});

describe("a cancelled message", () => {
  const cancelOf = (deliveryId: string, providerId: string | null): SyncTarget => ({
    step: "cancel",
    deliveryId,
    providerId,
  });

  it.effect("is stopped by the provider's ID", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const row = yield* addCall(tables, "cancel", cancelOf("gone", "message-1"));
      const { connection, synced } = yield* syncing();
      yield* (yield* workerOf(tables, connection)).drain;
      expect(synced).toEqual(["message-1"]);
      expect(yield* deliveryOf(tables, row)).toMatchObject({ state: "sent" });
    }),
  );

  it.effect("while it leaves: it stays cancelled, and is stopped once its ID is known", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const device = yield* addDevice(tables);
      const push = yield* addDelivery(tables, { deviceId: device.id });
      const answer = Promise.withResolvers<PushResult>();
      const leaving = yield* Queue.unbounded<true>();
      const { connection, synced } = yield* syncing(undefined, {
        deliver: () => {
          Queue.offerUnsafe(leaving, true);
          return answer.promise;
        },
      });
      const running = yield* Effect.forkChild((yield* workerOf(tables, connection)).run);
      yield* Queue.take(leaving);
      yield* Effect.promise(() =>
        tables.deliveries.updateMany({ where: { id: push.id }, data: { state: "cancelled" } }),
      );
      const row = yield* addCall(tables, "cancel", cancelOf(push.id, null));
      yield* clockUntil(
        settle.pipe(
          Effect.andThen(deliveryOf(tables, row)),
          Effect.repeat({ while: ({ nextAt }) => nextAt!.getTime() === NOW }),
        ),
      );
      expect(synced).toEqual([]);

      answer.resolve({ status: "accepted", id: "message-2" });
      yield* ended(tables, row);
      expect(synced).toEqual(["message-2"]);
      expect(yield* deliveryOf(tables, push)).toMatchObject({
        state: "cancelled",
        providerId: "message-2",
        leaseOwner: null,
      });
      yield* Fiber.interrupt(running);
    }),
  );

  it.effect("that the provider never took needs no call", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const push = yield* addDelivery(tables, { state: "cancelled" });
      const row = yield* addCall(tables, "cancel", cancelOf(push.id, null));
      const { connection, synced } = yield* syncing();
      yield* (yield* workerOf(tables, connection)).drain;
      expect(synced).toEqual([]);
      expect(yield* deliveryOf(tables, row)).toMatchObject({ state: "skipped" });
    }),
  );
});

describe("a broadcast", () => {
  const target = { kind: "audience", audience: { group: "depot" } };
  const broadcast = (tables: ServiceTables) =>
    addDelivery(tables, { userId: "", target: target as never });

  it.effect("is handed to the provider with its audience, once", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const row = yield* broadcast(tables);
      const { connection, made } = yield* fakeConnection();
      yield* (yield* workerOf(tables, connection)).drain;
      expect(made.map(({ push }) => push.target)).toEqual([target]);
      expect(yield* deliveryOf(tables, row)).toMatchObject({ state: "sent", target: null });
    }),
  );

  it.effect("that matched nobody is skipped and removes no device", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addDevice(tables);
      const row = yield* broadcast(tables);
      const { connection } = yield* fakeConnection(() => ({ status: "gone", reason: "Nobody." }));
      yield* (yield* workerOf(tables, connection)).drain;
      expect(yield* deliveryOf(tables, row)).toMatchObject({ state: "skipped" });
      expect(yield* Effect.promise(() => tables.devices.count())).toBe(1);
    }),
  );
});
