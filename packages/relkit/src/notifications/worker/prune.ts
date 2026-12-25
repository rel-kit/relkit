/**
 * Removes what the service no longer needs (Labs, design D10): devices nobody opened for
 * `devices.staleAfter`, inbox rows past `inbox.retention` and deliveries that ended 30 days ago. It
 * goes in batches that each commit, and every delete repeats its condition, so several servers can
 * do it at once and a row that changed in between stays.
 */
import { Clock, Effect, Schedule } from "effect";
import { durationToMillis } from "../../jobs/duration.js";
import type { ConfiguredPushEntry } from "../configured-push.js";
import type { ServiceTables } from "../service/context.js";
import { UNFINISHED } from "../service/delivery-rows.js";
import { storeDeviceCalls } from "../service/device-calls.js";
import type { NotificationsProps } from "../service/options.js";
import { MAX_ROWS } from "../service/row-pages.js";
import { syncTargetOf } from "../service/sync-target.js";
import { statement, type DeliveryStoreError } from "./statement.js";
import { logPruningFailed, logSyncFailed } from "./worker-log.js";

/** Rows per statement, which keeps each one short beside the requests of the application. */
const BATCH = 500;

/** How long a delivery is kept after it ended. One without a ttl that never ended goes as long. */
const DELIVERIES_KEPT_MS = 30 * 24 * 60 * 60_000;

const NOT_SENT = "No entry of providers.push sent it in time.";

type DeliveryUpdate = Parameters<ServiceTables["deliveries"]["updateMany"]>[0];
type DeliveryWhere = NonNullable<DeliveryUpdate["where"]>;
type DeliveryData = DeliveryUpdate["data"];
type Rows = readonly { readonly id: string }[];

/**
 * Removes old rows at once and then every hour.
 * @param tables - The repositories, outside every invocation.
 * @param props - The options of the mount, which hold two of the three limits.
 * @param entries - The entries of the application, whose groups a removed device leaves.
 * @returns Nothing: it runs until it is interrupted. A failure is logged and tried an hour later.
 */
export function pruneHourly(
  tables: ServiceTables,
  props: NotificationsProps,
  entries: readonly ConfiguredPushEntry[],
): Effect.Effect<void> {
  return prune(tables, props, entries).pipe(
    Effect.catchTag("DeliveryStoreError", logPruningFailed),
    Effect.repeat(Schedule.spaced("1 hour")),
    Effect.asVoid,
  );
}

/**
 * Removes the rows that are old now.
 * @param tables - The repositories.
 * @param props - The options of the mount.
 * @param entries - The entries of the application, whose groups a removed device leaves.
 * @returns Nothing, once no old row is left.
 */
export const prune = Effect.fn("NotificationsWorker.prune")(function* (
  tables: ServiceTables,
  { devices, inbox }: NotificationsProps,
  entries: readonly ConfiguredPushEntry[],
) {
  const now = yield* Clock.currentTimeMillis;
  const before = (age: number) => new Date(now - age);
  yield* endAbandoned(tables, new Date(now), before(DELIVERIES_KEPT_MS));
  const unseen = before(durationToMillis(devices.staleAfter));
  yield* pruneDevices(tables, entries, [unseen, new Date(now)]);
  yield* pruneItems(tables, before(durationToMillis(inbox.retention)));
  yield* pruneDeliveries(tables, before(DELIVERIES_KEPT_MS));
});

/**
 * Ends the deliveries that no worker ends: those of an entry the application no longer has. Until
 * their ttl they wait, since during a deployment another instance may still have the entry.
 */
const endAbandoned = Effect.fn("NotificationsWorker.endAbandoned")(function* (
  { deliveries }: ServiceTables,
  now: Date,
  oldest: Date,
) {
  const free = {
    $or: [{ state: "pending" as const }, { state: "sending" as const, leaseUntil: { $lte: now } }],
  };
  const expired = { ...free, finishedAt: null, expiresAt: { $lte: now } };
  const timeless = { ...free, finishedAt: null, expiresAt: null, createdAt: { $lt: oldest } };
  const cleared = {
    finishedAt: now,
    message: null,
    target: null,
    leaseOwner: null,
    leaseUntil: null,
    lastError: NOT_SENT,
  };
  for (const [where, state] of [
    [expired, "expired"],
    [{ ...timeless, kind: "push" as const }, "failed"],
  ] as const)
    yield* inBatches(
      "deliveries.end",
      () => deliveries.findMany({ where, limit: BATCH }),
      (ids) =>
        deliveries.updateMany({
          where: { ...where, id: { $in: ids } },
          data: { ...cleared, state },
        }),
    );
  const syncs = { ...timeless, kind: { $ne: "push" as const } };
  yield* giveUpSyncs(deliveries, syncs, { ...cleared, state: "failed" }).pipe(
    Effect.repeat({ while: (found) => found === BATCH }),
  );
});

/**
 * Ends a batch of changes no provider took, each with its line. One at a time, so that of several
 * servers only the one that ended it says so.
 */
const giveUpSyncs = Effect.fn("NotificationsWorker.giveUpSyncs")(function* (
  deliveries: ServiceTables["deliveries"],
  where: DeliveryWhere,
  data: DeliveryData,
) {
  const rows = yield* statement("deliveries.end", () =>
    deliveries.findMany({ where, limit: BATCH }),
  );
  for (const row of rows) {
    const ended = yield* statement("deliveries.end", () =>
      deliveries.updateMany({ where: { ...where, id: row.id }, data }),
    );
    const target = syncTargetOf(row.target);
    const group = target !== undefined && "group" in target ? target.group : undefined;
    if (ended === 1) yield* logSyncFailed(row, { group, reason: NOT_SENT });
  }
  return rows.length;
});

/** A device leaves its groups with its row. One that is seen again meanwhile keeps both. */
function pruneDevices(
  tables: ServiceTables,
  entries: readonly ConfiguredPushEntry[],
  [before, now]: readonly [Date, Date],
) {
  const where = { lastSeenAt: { $lt: before } };
  const batch = statement("devices.prune", () =>
    tables.transaction(async (database) => {
      const left = await database.devices.findMany({ where, limit: BATCH });
      await storeDeviceCalls(database, entries, { left }, now);
      await database.devices.deleteMany({
        where: { ...where, id: { $in: left.map(({ id }) => id) } },
      });
      return left.length;
    }),
  );
  return batch.pipe(Effect.repeat({ while: (found) => found === BATCH }), Effect.asVoid);
}

function pruneDeliveries({ deliveries }: ServiceTables, before: Date) {
  const where = { finishedAt: { $lt: before } };
  return inBatches(
    "deliveries.prune",
    () => deliveries.findMany({ where, limit: BATCH }),
    (ids) => deliveries.deleteMany({ where: { ...where, id: { $in: ids } } }),
  );
}

/**
 * Removes old rows of the inbox, and with them their idempotency keys. One whose push still waits
 * stays, for `unless` reads it.
 */
const pruneItems = Effect.fn("NotificationsWorker.pruneItems")(function* (
  { items, deliveries }: ServiceTables,
  before: Date,
) {
  let after: { readonly createdAt: Date; readonly id: string } | undefined;
  for (;;) {
    const passed =
      after === undefined
        ? {}
        : {
            $or: [
              { createdAt: { $gt: after.createdAt } },
              { createdAt: after.createdAt, id: { $gt: after.id } },
            ],
          };
    const old = yield* statement("items.old", () =>
      items.findMany({
        where: { createdAt: { $lt: before }, ...passed },
        orderBy: { createdAt: "asc", id: "asc" },
        limit: BATCH,
      }),
    );
    if (old.length === 0) return;
    const ids = old.map(({ id }) => id);
    const kept = yield* itemsThatWait(deliveries, ids);
    const gone = ids.filter((id) => !kept.has(id));
    if (gone.length > 0)
      yield* statement("items.prune", () => items.deleteMany({ where: { id: { $in: gone } } }));
    if (old.length < BATCH) return;
    after = old.at(-1);
  }
});

/** The rows of the inbox that have a push which has not ended; each can have one for every device. */
const itemsThatWait = Effect.fn("NotificationsWorker.itemsThatWait")(function* (
  deliveries: ServiceTables["deliveries"],
  ids: readonly string[],
) {
  const waiting = new Set<string | null>();
  let read = 0;
  let found: number;
  do {
    const page = yield* statement("items.waiting", () =>
      deliveries.findMany({
        where: { itemId: { $in: ids }, state: { $in: UNFINISHED } },
        orderBy: { id: "asc" },
        limit: MAX_ROWS,
        offset: read,
      }),
    );
    page.forEach(({ itemId }) => waiting.add(itemId));
    found = page.length;
    read += found;
  } while (found === MAX_ROWS);
  return waiting;
});

/** Finds and changes rows until a batch is not full. */
function inBatches(
  operation: string,
  find: () => Promise<Rows>,
  change: (ids: readonly string[]) => Promise<number>,
): Effect.Effect<void, DeliveryStoreError> {
  const batch = Effect.gen(function* () {
    const rows = yield* statement(operation, find);
    if (rows.length > 0) yield* statement(operation, () => change(rows.map(({ id }) => id)));

    return rows.length;
  });
  return batch.pipe(Effect.repeat({ while: (found) => found === BATCH }), Effect.asVoid);
}
