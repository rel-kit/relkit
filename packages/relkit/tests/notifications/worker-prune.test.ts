/**
 * The hourly pruning of the notifications worker (Labs, design D10), on the test clock.
 */
import { describe, expect, it } from "@effect/vitest";
import { Clock, Deferred, Effect } from "effect";
import type { ServiceTables } from "../../src/notifications/service/context.js";
import { runNotificationsWorker } from "../../src/notifications/worker/notifications-worker.js";
import { prune } from "../../src/notifications/worker/prune.js";
import {
  addDelivery,
  addDevice,
  addItem,
  addMembership,
  BEACON,
  clockUntil,
  DAY,
  deliveryOf,
  MINUTE,
  NOW,
  openTables,
  PRIVATE,
  PROPS,
  quiet,
  until,
  withLog,
} from "./worker-fixture.js";

const ago = (age: number) => new Date(NOW - age);
const idsOf = (tables: ServiceTables, table: "devices" | "items" | "deliveries") => {
  const repository: { findMany(options: { limit: number }): Promise<readonly { id: string }[]> } =
    tables[table];
  return Effect.promise(() => repository.findMany({ limit: 1_000 })).pipe(
    Effect.map((rows) => rows.map(({ id }) => id)),
  );
};
const pruned = (tables: ServiceTables) => quiet(prune(tables, PROPS, [BEACON]));

describe("prune", () => {
  it.effect("removes a device that was not seen for staleAfter", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addDevice(tables, { lastSeenAt: ago(270 * DAY + 1) });
      const kept = yield* addDevice(tables, { lastSeenAt: ago(270 * DAY) });
      yield* pruned(tables);
      expect(yield* idsOf(tables, "devices")).toEqual([kept.id]);
    }),
  );

  it.effect("a removed device leaves the groups of its user", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addMembership(tables, "depot");
      yield* addDevice(tables, { lastSeenAt: ago(271 * DAY), addressHash: "old" });
      yield* addDevice(tables, { addressHash: "kept" });
      yield* pruned(tables);
      const calls = yield* Effect.promise(() => tables.deliveries.findMany());
      expect(calls).toMatchObject([
        {
          kind: "leave",
          connection: "default",
          target: { step: "device", groups: ["depot"], member: { addressHash: "old" } },
        },
      ]);
    }),
  );

  it.effect("removes a row of the inbox past its retention, unless its push still waits", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const old = { createdAt: ago(90 * DAY + 1) };
      const sent = yield* addItem(tables, old);
      yield* addDelivery(tables, { itemId: sent.id, state: "sent", finishedAt: ago(0) });
      const waiting = yield* addItem(tables, old);
      yield* addDelivery(tables, { itemId: waiting.id, nextAt: new Date(NOW + DAY) });
      const kept = yield* addItem(tables, { createdAt: ago(90 * DAY) });
      yield* pruned(tables);
      expect((yield* idsOf(tables, "items")).sort()).toEqual([waiting.id, kept.id].sort());
    }),
  );

  it.effect("removes a delivery 30 days after it ended, and none that has not", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addDelivery(tables, { state: "sent", finishedAt: ago(30 * DAY + 1) });
      const kept = yield* addDelivery(tables, { state: "failed", finishedAt: ago(30 * DAY) });
      const open = yield* addDelivery(tables, { createdAt: ago(300 * DAY) });
      yield* pruned(tables);
      expect((yield* idsOf(tables, "deliveries")).sort()).toEqual([kept.id, open.id].sort());
    }),
  );

  it.effect("ends the deliveries of an entry that is gone, once their time has passed", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const removed = { connection: "removed" };
      const past = yield* addDelivery(tables, { ...removed, expiresAt: ago(1) });
      const open = yield* addDelivery(tables, removed);
      const timeless = yield* addDelivery(tables, {
        ...removed,
        kind: "leave",
        expiresAt: null,
        createdAt: ago(31 * DAY),
      });
      yield* pruned(tables);
      expect(yield* deliveryOf(tables, past)).toMatchObject({ state: "expired", message: null });
      expect(yield* deliveryOf(tables, timeless)).toMatchObject({ state: "failed", message: null });
      expect(yield* deliveryOf(tables, open)).toMatchObject({ state: "pending", finishedAt: null });
    }),
  );

  it.effect("says which change of a group or a user it gave up, and of no push", () =>
    withLog((lines) =>
      Effect.gen(function* () {
        const tables = yield* openTables;
        const old = { connection: "gone", expiresAt: null, createdAt: ago(31 * DAY) };
        const member = { kind: "user", userId: PRIVATE.user };
        const targets = {
          join: { step: "member", group: "depot", member },
          leave: { step: "user", group: "night", members: [] },
          forget: { step: "forget", userId: PRIVATE.user },
          cancel: { step: "cancel", deliveryId: "one", providerId: null },
        } as const;
        for (const [kind, target] of Object.entries(targets))
          yield* addDelivery(tables, { ...old, kind: kind as never, target: target as never });
        yield* addDelivery(tables, old);
        yield* addDelivery(tables, { ...old, kind: "join", createdAt: ago(29 * DAY) });
        yield* pruned(tables);

        const log = lines.filter((line) => line.includes("RELKIT_NOTIFICATION_SYNC_FAILED"));
        expect(log).toHaveLength(4);
        for (const what of ["A join of the group depot", "A leave of the group night"])
          expect(log.join()).toContain(`${what} did not reach the provider of providers.push.gone`);
        expect(log.join()).toContain("A forget did not reach");
        expect(log.join()).toContain("A cancel did not reach");
        expect(log.join()).not.toContain(PRIVATE.user);
        expect(
          yield* Effect.promise(() => tables.deliveries.count({ where: { state: "failed" } })),
        ).toBe(5);
      }),
    ),
  );

  it.effect("goes on until no old row is left", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      const old = { createdAt: ago(100 * DAY) };
      yield* Effect.forEach(Array.from({ length: 1_100 }), () => addItem(tables, old));
      yield* pruned(tables);
      expect(yield* idsOf(tables, "items")).toEqual([]);
    }),
  );
});

describe("the worker of an application that only has an inbox", () => {
  it.effect("removes old rows when it starts and every hour, and looks for no delivery", () =>
    Effect.gen(function* () {
      const tables = yield* openTables;
      yield* addDevice(tables, { lastSeenAt: ago(300 * DAY) });
      const waiting = yield* addDelivery(tables);
      const stop = yield* Deferred.make<void>();
      const devices = Effect.promise(() => tables.devices.count());
      const emptied = until(Effect.map(devices, (left) => left === 0));
      yield* Effect.forkChild(
        quiet(
          runNotificationsWorker({
            tables,
            props: PROPS,
            connections: [],
            stopped: Deferred.await(stop),
            onWake: () => {},
          }),
        ),
      );
      yield* emptied;
      yield* addDevice(tables, { lastSeenAt: ago(300 * DAY) });
      const first = yield* Clock.currentTimeMillis;
      yield* clockUntil(emptied, MINUTE);
      expect((yield* Clock.currentTimeMillis) - first).toBeGreaterThanOrEqual(60 * MINUTE);
      expect((yield* Clock.currentTimeMillis) - first).toBeLessThan(61 * MINUTE);
      expect(yield* deliveryOf(tables, waiting)).toMatchObject({ state: "pending", attempts: 0 });
    }),
  );
});
