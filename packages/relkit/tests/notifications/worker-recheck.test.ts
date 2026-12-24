/**
 * The second look of the notifications worker (Labs, design D8): what changed since the send ends
 * the push, and then no provider is called.
 */
import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { uuidv7 } from "../../src/database/held-sends.js";
import type { ServiceTables } from "../../src/notifications/service/context.js";
import {
  addDelivery,
  addDevice,
  addItem,
  DAY,
  deliveryOf,
  fakeConnection,
  messageOf,
  MINUTE,
  NOW,
  openTables,
  PRIVATE,
  SECOND,
  withLog,
  workerOf,
} from "./worker-fixture.js";

/** A waiting push of a notification, and what happens to it when it is due. */
const pushOf = Effect.fn("pushOf")(function* (
  name = "plain",
  { item = {}, message = {}, row = {} }: { item?: object; message?: object; row?: object } = {},
  given: Parameters<typeof fakeConnection>[1] = {},
) {
  const tables = yield* openTables;
  const device = yield* addDevice(tables);
  const inbox = yield* addItem(tables, { notification: `orders.${name}`, ...item });
  const delivery = yield* addDelivery(tables, {
    deviceId: device.id,
    itemId: inbox.id,
    message: messageOf(name, message),
    ...row,
  });
  const { connection, made } = yield* fakeConnection(undefined, given);
  const worker = yield* workerOf(tables, connection);
  return { tables, device, inbox, made, worker, stored: deliveryOf(tables, delivery) };
});

const choose = (tables: ServiceTables, name: string, enabled: boolean) =>
  Effect.promise(() =>
    tables.preferences.insert({
      data: {
        id: uuidv7(),
        userId: PRIVATE.user,
        notification: `orders.${name}`,
        channel: "push",
        enabled,
      } as never,
    }),
  );

describe("a push whose time has come", () => {
  it.effect("after: it does not leave before its time", () =>
    Effect.gen(function* () {
      const run = yield* pushOf("plain", { row: { nextAt: new Date(NOW + 2 * MINUTE) } });
      yield* TestClock.adjust(2 * MINUTE - 1);
      yield* run.worker.drain;
      expect(run.made).toHaveLength(0);
      yield* TestClock.adjust(1);
      yield* run.worker.drain;
      expect(run.made).toHaveLength(1);
      expect(yield* run.stored).toMatchObject({ state: "sent" });
    }),
  );

  it.effect.each([
    ["unlessSeen", { seenAt: new Date(NOW) }, "skipped"],
    ["unlessSeen", {}, "sent"],
    ["unlessRead", { seenAt: new Date(NOW), readAt: new Date(NOW) }, "skipped"],
    ["unlessRead", { seenAt: new Date(NOW) }, "sent"],
  ] as const)("%s with %o ends as %s", ([name, item, state]) =>
    Effect.gen(function* () {
      const run = yield* pushOf(name, { item });
      yield* run.worker.drain;
      expect(yield* run.stored).toMatchObject({ state });
      expect(run.made).toHaveLength(state === "sent" ? 1 : 0);
    }),
  );

  it.effect.each([
    ["plain", false, "skipped"],
    ["plain", true, "sent"],
    ["optIn", undefined, "skipped"],
    ["optIn", true, "sent"],
    ["required", false, "sent"],
    ["ofAnotherVersion", undefined, "sent"],
  ] as const)("%s with the push choice %s ends as %s", ([name, enabled, state]) =>
    Effect.gen(function* () {
      const run = yield* pushOf(name);
      if (enabled !== undefined) yield* choose(run.tables, name, enabled);
      yield* run.worker.drain;
      expect(yield* run.stored).toMatchObject({ state });
    }),
  );

  it.effect("ends as expired when its ttl has passed", () =>
    Effect.gen(function* () {
      const run = yield* pushOf();
      yield* TestClock.adjust(DAY);
      yield* run.worker.drain;
      expect(run.made).toHaveLength(0);
      expect(yield* run.stored).toMatchObject({ state: "expired", message: null });
    }),
  );

  it.effect.each([
    ["belongs to another user", { userId: "another" }],
    ["changed to another adapter", { adapter: "herald" }],
    ["has a kind of address the entry does not take", { addressKind: "fid" }],
  ] as const)("is skipped when its device %s", ([, data]) =>
    Effect.gen(function* () {
      const run = yield* pushOf();
      yield* Effect.promise(() =>
        run.tables.devices.update({ where: { id: run.device.id }, data: data as object }),
      );
      yield* run.worker.drain;
      expect(run.made).toHaveLength(0);
      expect(yield* run.stored).toMatchObject({ state: "skipped" });
    }),
  );

  it.effect("is skipped when its device is gone", () =>
    Effect.gen(function* () {
      const run = yield* pushOf();
      yield* Effect.promise(() => run.tables.devices.deleteMany({ where: { id: run.device.id } }));
      yield* run.worker.drain;
      expect(yield* run.stored).toMatchObject({ state: "skipped" });
    }),
  );
});

describe("the message an adapter gets", () => {
  it.effect("has an absolute address and the seconds that are left", () =>
    Effect.gen(function* () {
      const run = yield* pushOf("plain", {
        message: { url: "/orders/7?tab=map" },
        row: { expiresAt: new Date(NOW + 90 * SECOND) },
      });
      yield* TestClock.adjust(30 * SECOND);
      yield* run.worker.drain;
      expect(run.made[0]!.push.message).toMatchObject({
        url: "https://shop.example/orders/7?tab=map",
        ttlSeconds: 60,
      });
    }),
  );

  it.effect("has no address without an appUrl, and one line says so", () =>
    withLog((lines) =>
      Effect.gen(function* () {
        const run = yield* pushOf(
          "plain",
          { message: { url: "/orders/7" } },
          { appUrl: undefined },
        );
        yield* addDelivery(run.tables, {
          deviceId: run.device.id,
          message: messageOf("plain", { url: "/orders/8" }),
        });
        yield* run.worker.drain;
        expect(run.made.map(({ push }) => push.message.url)).toEqual([undefined, undefined]);
        expect(lines).toHaveLength(1);
        expect(lines[0]).toContain("providers.push.default has no appUrl");
        expect(lines[0]).not.toContain("/orders");
      }),
    ),
  );
});
