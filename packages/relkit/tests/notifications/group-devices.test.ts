/** The groups that a device leaves when it goes from its user (design D10 and D23). */
import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { storeDevice } from "../../src/notifications/service/store-device.js";
import { MAX_DEVICES } from "../../src/notifications/service/user-devices.js";
import {
  addDelivery,
  addDevice,
  addMembership,
  BEACON,
  NOW,
  openTables,
  PRIVATE,
  SECOND,
} from "./worker-fixture.js";

it.effect("the device a new one takes the place of leaves the groups of its user", () =>
  Effect.gen(function* () {
    const tables = yield* openTables;
    yield* addMembership(tables, "depot");
    const [oldest] = yield* Effect.forEach(Array.from({ length: MAX_DEVICES }), (_, index) =>
      addDevice(tables, {
        address: `token-${index}`,
        addressHash: `hash-${index}`,
        lastSeenAt: new Date(NOW - (MAX_DEVICES - index) * SECOND),
      }),
    );
    const added = {
      installationId: crypto.randomUUID(),
      adapter: "beacon",
      platform: "web",
      address: { kind: "token", token: "token-new" },
    } as const;
    yield* Effect.promise(() =>
      storeDevice(tables, oldest!.userId, added, new Date(NOW), [BEACON]),
    );

    const calls = yield* Effect.promise(() => tables.deliveries.findMany({}));
    const leaves = calls.filter(({ kind }) => kind === "leave");
    expect(leaves.map(({ target }) => target)).toMatchObject([
      { step: "device", groups: ["depot"], member: { addressHash: oldest!.addressHash } },
    ]);
  }),
);

it.effect("a device leaves the groups its user is being taken out of, whose calls missed it", () =>
  Effect.gen(function* () {
    const tables = yield* openTables;
    yield* addMembership(tables, "depot");
    const device = yield* addDevice(tables);
    const removal = (group: string, given: object = {}) =>
      addDelivery(tables, {
        kind: "leave",
        target: { step: "user", group, members: [] },
        message: null,
        ...given,
      });
    yield* removal("night");
    yield* removal("harbour", { state: "sending", leaseUntil: new Date(NOW - 1) });
    yield* removal("over", { state: "sent" });
    yield* removal("of-another", { userId: "another" });
    yield* removal("joined", { kind: "join" });

    const moved = {
      installationId: device.installationId,
      adapter: "beacon",
      platform: "web",
      address: { kind: "token", token: PRIVATE.token },
    } as const;
    yield* Effect.promise(() => storeDevice(tables, "next-user", moved, new Date(NOW), [BEACON]));

    const calls = yield* Effect.promise(() => tables.deliveries.findMany({}));
    const leaves = calls.flatMap(({ target }) => {
      const { step, groups } = target as { step: string; groups?: readonly string[] };
      return step === "device" && groups!.length > 0 ? [[...groups!].sort()] : [];
    });
    expect(leaves).toEqual([["depot", "harbour", "night"]]);
  }),
);
