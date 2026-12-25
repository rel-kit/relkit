/**
 * The latest calls to the push providers, as the Inspector shows them (Labs, design D16). A row holds
 * the address of a device in `target`, so each field that leaves is named here, and none is copied.
 */
import type { JsonValue } from "relkit/contracts";
import { LOCAL_OUTBOX, type ConfiguredPushEntry } from "../notifications/configured-push.js";
import type { ServiceTables } from "../notifications/service/context.js";
import { syncTargetOf, type StoredMember } from "../notifications/service/sync-target.js";
import type { DeliveryRow } from "../notifications/worker/delivery.types.js";
import type {
  InspectorDeliveriesRequest,
  InspectorNotificationDelivery,
} from "./notification-actions.types.js";
import { shownAudience } from "./notification-audience.js";
import { isRecord } from "./shared.js";

type Device = InspectorNotificationDelivery["device"];

/** The calls one statement reads while it looks for those of a notification, and how many
 * statements it makes: it looks at the newest 10,000 calls of the application. */
const PAGE = 500;
const PAGES = 20;

/**
 * Reads the newest calls. Those of one notification are found among the newest 10,000 calls of all.
 * @param tables - The service's tables.
 * @param entries - The push entries of the application.
 * @param request - The notification, by its name, and how many.
 * @returns The calls, the newest first.
 */
export async function latestDeliveries(
  tables: ServiceTables,
  entries: readonly ConfiguredPushEntry[],
  { notificationId, limit }: InspectorDeliveriesRequest,
): Promise<readonly InspectorNotificationDelivery[]> {
  const rows =
    notificationId === undefined
      ? await tables.deliveries.findMany({ orderBy: { id: "desc" }, limit })
      : await deliveriesOf(tables, notificationId, limit);
  const items = await tables.items.findMany(
    byKeys(
      "id",
      rows.map(({ itemId }) => itemId),
    ),
  );
  const names = new Map(items.map(({ id, notification }) => [id, notification]));

  const members = new Map(rows.map((row) => [row.id, deviceMemberOf(row)]));
  const hashes = [...members.values()].map((member) => member?.addressHash);
  const [byId, byHash] = [
    await tables.devices.findMany(
      byKeys(
        "id",
        rows.map(({ deviceId }) => deviceId),
      ),
    ),
    await tables.devices.findMany(byKeys("addressHash", hashes)),
  ];
  const deviceOf = (row: DeliveryRow): Device => {
    const member = members.get(row.id);
    const found =
      byId.find(({ id }) => id === row.deviceId) ??
      byHash.find(({ addressHash }) => addressHash === member?.addressHash);
    if (found !== undefined)
      return {
        adapter: found.adapter,
        platform: found.platform,
        lastSeenAt: found.lastSeenAt.toISOString(),
      };
    const adapter = entries.find(({ key }) => key === row.connection)?.adapter;
    if (member === undefined || adapter === undefined) return null;
    return { adapter, platform: member.platform, lastSeenAt: null };
  };
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    state: row.state,
    attempts: row.attempts,
    lastError: row.lastError,
    notification: (row.itemId === null ? undefined : names.get(row.itemId)) ?? null,
    itemId: row.itemId,
    entry: row.connection === LOCAL_OUTBOX ? null : row.connection,
    userId: row.userId === "" ? null : row.userId,
    to: audienceOf(row, entries),
    group: groupOf(row.target),
    device: deviceOf(row),
    createdAt: row.createdAt.toISOString(),
    nextAt: row.state === "pending" ? row.nextAt.toISOString() : null,
    finishedAt: row.finishedAt?.toISOString() ?? null,
  }));
}

/**
 * The newest calls of one notification. It walks the calls by their key, page by page, and asks which
 * of a page belong to it: an order over the notification's own items would sort them all, and the
 * newest items can be ones that were never pushed.
 */
async function deliveriesOf(
  { deliveries, items }: ServiceTables,
  notification: string,
  limit: number,
): Promise<readonly DeliveryRow[]> {
  const found: DeliveryRow[] = [];
  let before: string | undefined;
  for (let page = 0; page < PAGES && found.length < limit; page += 1) {
    const rows = await deliveries.findMany({
      ...(before === undefined ? {} : { where: { id: { $lt: before } } }),
      orderBy: { id: "desc" },
      limit: PAGE,
    });
    const { where, limit: most } = byKeys(
      "id",
      rows.map(({ itemId }) => itemId),
    );
    const own = await items.findMany({ where: { ...where, notification }, limit: most });
    const ids = new Set<string | null>(own.map(({ id }) => id));
    found.push(...rows.filter(({ itemId }) => ids.has(itemId)));
    if (rows.length < PAGE) break;
    before = rows.at(-1)?.id;
  }
  return found.slice(0, limit);
}

/** The rows with one of the values, each once; at most as many as calls are read. */
function byKeys<Key extends string>(key: Key, values: readonly (string | null | undefined)[]) {
  const known = [...new Set(values.filter((value) => value !== null && value !== undefined))];
  return {
    where: { [key]: { $in: known } } as { readonly [Name in Key]: { readonly $in: string[] } },
    limit: Math.max(known.length, 1),
  };
}

function deviceMemberOf({
  kind,
  target,
}: DeliveryRow): Extract<StoredMember, { kind: "device" }> | undefined {
  const sync = kind === "push" ? undefined : syncTargetOf(target);
  if (sync?.step !== "member" && sync?.step !== "device") return undefined;
  return sync.member.kind === "device" ? sync.member : undefined;
}

function groupOf(target: JsonValue | null): string | null {
  const sync = syncTargetOf(target);
  return sync?.step === "member" || sync?.step === "user" ? sync.group : null;
}

function audienceOf(
  { target, connection }: DeliveryRow,
  entries: readonly ConfiguredPushEntry[],
): InspectorNotificationDelivery["to"] {
  if (!isRecord(target) || target.kind !== "audience" || !isRecord(target.audience)) return null;
  return shownAudience(target.audience, entries, connection);
}
