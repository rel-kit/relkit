/** The devices of the users a notification is sent to. */
import type { ServiceTables } from "./context.js";
import { MAX_ROWS } from "./row-pages.js";

/** The most devices a user keeps; the least recently seen goes first. */
export const MAX_DEVICES = 20;

/** Users per read: two registrations at once can leave a user a device over the limit. */
const USERS_PER_READ = MAX_ROWS / (MAX_DEVICES + 5);

/** One device of a user. */
export type UserDevice = Awaited<ReturnType<typeof readDevices>>[number];

/**
 * Reads the devices of several users in a few statements.
 * @param database - The service's tables.
 * @param users - The users.
 * @returns Each user that has a device, with their devices, the last seen first.
 */
export async function devicesByUser(
  database: ServiceTables,
  users: readonly string[],
): Promise<ReadonlyMap<string, readonly UserDevice[]>> {
  const found = new Map<string, UserDevice[]>();
  for (let start = 0; start < users.length; start += USERS_PER_READ)
    for (const device of await readDevices(database, users.slice(start, start + USERS_PER_READ))) {
      const devices = found.get(device.userId) ?? [];
      devices.push(device);
      found.set(device.userId, devices);
    }
  return found;
}

function readDevices(database: ServiceTables, users: readonly string[]) {
  return database.devices.findMany({
    where: { userId: { $in: users } },
    orderBy: { lastSeenAt: "desc", id: "desc" },
    limit: MAX_ROWS,
  });
}
