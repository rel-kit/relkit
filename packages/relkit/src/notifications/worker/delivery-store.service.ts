/**
 * The statements of the worker (Labs, design D8), each one committed on its own: no transaction is
 * open while a provider is called. A claim and an outcome are conditional updates, so of two
 * instances one wins, on every database and without `SKIP LOCKED`.
 */
import { Context, Effect, Layer } from "effect";
import { uuidv7 } from "../../database/held-sends.js";
import type { ServiceTables } from "../service/context.js";
import { storeCalls, type SyncCall } from "../service/group-calls.js";
import { syncTargetOf } from "../service/sync-target.js";
import type { ClaimedDelivery, DeliveryChange, DeliveryRow } from "./delivery.types.js";
import { LEASE_MS } from "./limits.js";
import { syncReadsOf } from "./sync-reads.js";
import { statement } from "./statement.js";

/** Looks for the deliveries of one connection that are due. */
export interface DueQuery {
  readonly connection: string;
  /** The kinds of call this version of the worker makes; another kind stays for one that does. */
  readonly kinds: readonly DeliveryRow["kind"][];
  readonly now: Date;
  readonly limit: number;
}

/** The deliveries, and what the worker reads before a call. */
export class DeliveryStore extends Context.Service<DeliveryStore>()(
  "relkit/notifications/DeliveryStore",
  {
    make: Effect.fn("DeliveryStore.make")((tables: ServiceTables) =>
      Effect.succeed({
        due: dueIn(tables),
        claim: claimIn(tables),
        settle: settleIn(tables),
        settleCancelled: settleCancelledIn(tables),
        expand: expandIn(tables),
        ...syncReadsOf(tables),
        ...readsOf(tables),
        /** Removes a device, unless it has registered another address since the call. */
        removeDevice: Effect.fn("DeliveryStore.removeDevice")((id: string, addressHash: string) =>
          statement("device.remove", () =>
            tables.devices.deleteMany({ where: { id, addressHash } }),
          ),
        ),
      }),
    ),
  },
) {}

/**
 * The store on the tables of the service.
 * @param tables - The repositories, outside every invocation.
 * @returns Its Layer.
 */
export function deliveryStoreLayer(tables: ServiceTables): Layer.Layer<DeliveryStore> {
  return Layer.effect(DeliveryStore, DeliveryStore.make(tables));
}

function dueIn({ deliveries }: ServiceTables) {
  return Effect.fn("DeliveryStore.due")(function* ({ connection, kinds, now, limit }: DueQuery) {
    const own = { connection, kind: { $in: kinds } };
    // Two statements, since each follows the index and an `$or` of both would sort every due row.
    const lost = yield* statement("deliveries.lost", () =>
      deliveries.findMany({
        where: { ...own, state: "sending", leaseUntil: { $lte: now } },
        limit,
      }),
    );
    const waiting = yield* statement("deliveries.due", () =>
      deliveries.findMany({
        where: { ...own, state: "pending", nextAt: { $lte: now } },
        orderBy: { nextAt: "asc" },
        limit,
      }),
    );

    return [...lost, ...waiting];
  });
}

function claimIn({ deliveries }: ServiceTables) {
  return Effect.fn("DeliveryStore.claim")(function* (row: DeliveryRow, now: Date) {
    const owner = yield* Effect.sync(uuidv7);
    const claimed: ClaimedDelivery = {
      ...row,
      state: "sending",
      attempts: row.attempts + 1,
      leaseOwner: owner,
      leaseUntil: new Date(now.getTime() + LEASE_MS),
    };
    const { state, attempts, leaseOwner, leaseUntil } = claimed;
    // The row may be older than what another instance made of it, so every value it depends on counts.
    const held = row.state === "sending" ? { leaseOwner: row.leaseOwner } : { nextAt: row.nextAt };
    const updated = yield* statement("delivery.claim", () =>
      deliveries.updateMany({
        where: { id: row.id, state: row.state, attempts: row.attempts, ...held },
        data: { state, attempts, leaseOwner, leaseUntil },
      }),
    );

    return updated === 1 ? claimed : undefined;
  });
}

function settleIn({ deliveries }: ServiceTables) {
  /** Writes what became of a delivery; false when it is no longer this worker's. */
  return Effect.fn("DeliveryStore.settle")(function* (
    { id, leaseOwner, target }: ClaimedDelivery,
    change: DeliveryChange,
    now: Date,
  ) {
    const own = { id, state: "sending" as const, leaseOwner };
    // The row of a removed user goes once the provider has nothing more of the user to give up.
    const isDone = change.state === "sent" || change.state === "skipped";
    if (isDone && syncTargetOf(target)?.erase === true)
      return (
        (yield* statement("delivery.erase", () => deliveries.deleteMany({ where: own }))) === 1
      );

    // A finished delivery keeps no text and no receiver's address.
    const finished =
      change.state === "pending" ? {} : { finishedAt: now, message: null, target: null };
    const updated = yield* statement("delivery.settle", () =>
      deliveries.updateMany({
        where: own,
        data: { ...change, ...finished, leaseOwner: null, leaseUntil: null },
      }),
    );

    return updated === 1;
  });
}

function settleCancelledIn({ deliveries }: ServiceTables) {
  /** Gives back a push that was cancelled during its call, with the ID by which it is stopped. */
  return Effect.fn("DeliveryStore.settleCancelled")(
    ({ id, leaseOwner }: ClaimedDelivery, providerId: string | null) =>
      statement("delivery.settle-cancelled", () =>
        deliveries.updateMany({
          where: { id, state: "cancelled", leaseOwner },
          data: { providerId, leaseOwner: null, leaseUntil: null },
        }),
      ),
  );
}

function expandIn(tables: ServiceTables) {
  /** Puts the calls of a change in its place, all of them or none. */
  return Effect.fn("DeliveryStore.expand")(
    ({ id, leaseOwner, userId }: ClaimedDelivery, calls: readonly SyncCall[], now: Date) =>
      statement("delivery.expand", () =>
        tables.transaction(async (database) => {
          // The row of a user who was removed meanwhile names none, and its calls must not either.
          const own = { id, state: "sending" as const, leaseOwner, userId };
          const removed = await database.deliveries.deleteMany({ where: own });
          if (removed === 1) await storeCalls(database, calls, now);
          return removed === 1;
        }),
      ),
  );
}

function readsOf({ devices, items, preferences }: ServiceTables) {
  return {
    device: Effect.fn("DeliveryStore.device")((id: string) =>
      statement("device.read", () => devices.findOne({ where: { id } })),
    ),
    item: Effect.fn("DeliveryStore.item")((id: string) =>
      statement("item.read", () => items.findOne({ where: { id } })),
    ),
    pushChoice: Effect.fn("DeliveryStore.pushChoice")((userId: string, notification: string) =>
      statement("preference.read", () =>
        preferences.findOne({ where: { userId, notification, channel: "push" } }),
      ).pipe(Effect.map((choice) => choice?.enabled)),
    ),
  };
}
