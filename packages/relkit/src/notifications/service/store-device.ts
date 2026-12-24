/**
 * The row of a device (design D10). An installation and an address belong to one user at a time,
 * and two requests may claim either at once, so the unique keys of the table decide and the one
 * that lost tries again. A device that moves to another user gets a new row and with it a new ID,
 * so that no push that waits for the user before finds it.
 *
 * On MySQL many requests that claim one installation or one address at the same moment can still end
 * in a deadlock, which undoes a whole invocation there: that request fails, and the table is right.
 */
import { uuidv7 } from "../../database/held-sends.js";
import type { ServiceTables } from "./context.js";
import type { DeviceInput } from "./device-input.js";
import type { ConfiguredPushEntry } from "../configured-push.js";
import { storeDeviceCalls } from "./device-calls.js";
import { MAX_DEVICES, type UserDevice } from "./user-devices.js";
import { databaseCodeOf, isWriteConflict } from "./write-conflict.js";

const ATTEMPTS = 10;

/**
 * Gives a device to a user, and takes the installation and the address from any other.
 * @param database - The service's tables.
 * @param userId - The signed-in user.
 * @param device - The device.
 * @param now - The time it was seen.
 * @param entries - The entries that keep groups, which the device joins, and one it replaces leaves.
 * @throws Error when other requests kept claiming the device. It names no address, and neither
 *   does the failure of the database, which holds the statement.
 */
export async function storeDevice(
  database: ServiceTables,
  userId: string,
  device: DeviceInput,
  now: Date,
  entries: readonly ConfiguredPushEntry[],
): Promise<void> {
  const row = await rowOf(userId, device, now);
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const stored = await database
      .transaction(async (tables) => {
        if (attempt > 1) await seePresentRows(tables, row);
        const { joined, left } = await claim(tables, row, now);
        const dropped = await dropOldest(tables, row);
        await storeDeviceCalls(tables, entries, { joined, left: [...left, ...dropped] }, now);
        return true;
      })
      .catch((cause: unknown) => {
        if (!isWriteConflict(cause)) throw withoutStatement(cause);
        return false;
      });
    if (stored) return;
  }
  throw new Error("Other requests registered the same device at the same time.");
}

type DeviceRow = Awaited<ReturnType<typeof rowOf>>;

async function rowOf(
  userId: string,
  { installationId, adapter, platform, address, locale }: DeviceInput,
  now: Date,
) {
  const value = address.kind === "token" ? address.token : address.fid;
  return {
    installationId: installationId.toLowerCase(),
    userId,
    adapter,
    platform,
    addressKind: address.kind,
    address: value,
    addressHash: await sha256(value),
    locale: locale ?? null,
    lastSeenAt: now,
  };
}

/**
 * Writes the row by what the table holds, and says which devices came and went by it. On MySQL a
 * delete or an update that matches nothing locks the gap, and two registrations of one new device,
 * which are the usual ones at the same time, would deadlock on it.
 */
async function claim(tables: ServiceTables, row: DeviceRow, now: Date) {
  const { installationId, userId, addressHash, adapter } = row;
  const where = { $or: [{ installationId }, { addressHash }] };
  const isOwn = (device: UserDevice) =>
    device.installationId === installationId && device.userId === userId;
  let found = await tables.devices.findMany({ where });
  if (found.some((device) => !isOwn(device))) {
    // Locked by the unique keys, as another request that claims them locks them: MySQL ends two
    // that lock one row in different orders with a deadlock.
    await seePresentRows(tables, row);
    found = await tables.devices.findMany({ where });
  }
  const own = found.find(isOwn);
  const held = found.filter((device) => device !== own);
  if (held.length > 0)
    await tables.devices.deleteMany({ where: { id: { $in: held.map(({ id }) => id) } } });
  const updated =
    own === undefined ? null : await tables.devices.update({ where: { id: own.id }, data: row });
  const stored =
    updated ?? (await tables.devices.insert({ data: { ...row, id: uuidv7(), createdAt: now } }));

  const stays = own?.addressHash === addressHash && own.adapter === adapter;
  if (own === undefined || stays) return { joined: stays ? undefined : stored, left: held };
  return { joined: stored, left: [...held, own] };
}

/**
 * Makes the rows another request stored readable. A transaction of MySQL keeps reading the rows it
 * read first, and only what it wrote itself is read as it is now.
 */
async function seePresentRows(tables: ServiceTables, row: DeviceRow): Promise<void> {
  const { installationId, addressHash } = row;
  await tables.devices.updateMany({
    where: { $or: [{ installationId }, { addressHash }] },
    data: { lastSeenAt: new Date(0) },
  });
}

/** Keeps the devices of a user under the limit; the one just stored always stays. */
async function dropOldest(tables: ServiceTables, row: DeviceRow): Promise<readonly UserDevice[]> {
  const others = await tables.devices.findMany({
    where: { userId: row.userId, installationId: { $ne: row.installationId } },
    orderBy: { lastSeenAt: "desc", id: "desc" },
  });
  const over = others.slice(MAX_DEVICES - 1);
  if (over.length > 0)
    await tables.devices.deleteMany({ where: { id: { $in: over.map(({ id }) => id) } } });
  return over;
}

/** The driver's own error quotes the statement with its values, and the address is one. */
function withoutStatement(cause: unknown): Error {
  const code = databaseCodeOf(cause);
  return new Error(
    `The device could not be stored${typeof code === "string" ? ` (${code})` : ""}.`,
  );
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
