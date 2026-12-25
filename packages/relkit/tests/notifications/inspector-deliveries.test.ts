/**
 * The deliveries the Inspector shows (Labs, design D16), read from the tables: those of one
 * notification are its newest ones, however many others came after them, and an audience leaves
 * without the addresses of devices in it.
 */
import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { uuidv7 } from "../../src/database/held-sends.js";
import { latestDeliveries } from "../../src/inspector-api/notification-deliveries.js";
import type { ConfiguredPushEntry } from "../../src/notifications/configured-push.js";
import type { ServiceTables } from "../../src/notifications/service/context.js";
import { addDelivery, addItem, HERALD, openTables } from "./worker-fixture.js";

const ORDERS = "orders.orderShipped";
/** An entry whose adapter has audiences of single devices. */
const LISTS: ConfiguredPushEntry = {
  ...HERALD,
  behavior: {
    targets: "user",
    audiences: { maxBytes: 3_000, addressFields: ["devices"] },
  },
};
const read = (tables: ServiceTables, limit: number, notificationId?: string) =>
  Effect.promise(() =>
    latestDeliveries(tables, [LISTS], {
      limit,
      ...(notificationId === undefined ? {} : { notificationId }),
    }),
  );
const push = Effect.fn("push")(function* (tables: ServiceTables, notification: string) {
  const { id } = yield* addItem(tables, { notification });
  return yield* addDelivery(tables, { itemId: id, state: "failed" });
});

it.effect("items without a push hide no older delivery of the notification", () =>
  Effect.gen(function* () {
    const tables = yield* openTables;
    const failed = yield* push(tables, ORDERS);
    for (let item = 0; item < 5; item += 1) yield* addItem(tables, { notification: ORDERS });
    const [first] = yield* read(tables, 3, ORDERS);
    expect(first).toMatchObject({ id: failed.id, notification: ORDERS, state: "failed" });
  }),
);

it.effect("it answers the newest of the notification, past pages of other calls", () =>
  Effect.gen(function* () {
    const tables = yield* openTables;
    const own: string[] = [];
    for (let turn = 0; turn < 3; turn += 1) own.unshift((yield* push(tables, ORDERS)).id);
    // More calls than one page has, about another notification and about none.
    for (let turn = 0; turn < 550; turn += 1)
      yield* addDelivery(tables, { kind: "join", itemId: turn % 2 === 0 ? null : uuidv7() });
    yield* push(tables, "orders.other");

    const listed = yield* read(tables, 2, ORDERS);
    expect(listed.map(({ id }) => id)).toEqual(own.slice(0, 2));
    expect(yield* read(tables, 50, "orders.never")).toEqual([]);
    expect(yield* read(tables, 50)).toHaveLength(50);
  }),
);

it.effect("an audience of single devices is listed without their addresses", () =>
  Effect.gen(function* () {
    const tables = yield* openTables;
    const audienceOf = Effect.fn("audienceOf")(function* (provider: object, connection: string) {
      const target = { kind: "audience", audience: { provider } } as never;
      yield* addDelivery(tables, { userId: "", connection, target });
      return (yield* read(tables, 1))[0]?.to;
    });
    const provider = { devices: ["9a5b2e4c"], segments: ["Active"] };
    expect(yield* audienceOf(provider, "users")).toEqual({
      provider: { devices: "[REDACTED]", segments: ["Active"] },
    });
    // The entry was renamed while the push waited.
    expect(yield* audienceOf(provider, "removed")).toEqual({ provider: "[REDACTED]" });
  }),
);
