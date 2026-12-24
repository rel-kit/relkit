/** Who is in which group (design D23): the table the calls to a provider follow. */
import type { ServiceTables } from "./context.js";
import { UNFINISHED } from "./delivery-rows.js";
import { everyRow } from "./row-pages.js";
import { syncTargetOf } from "./sync-target.js";
import { isWriteConflict } from "./write-conflict.js";

/**
 * Adds users to a group. One who is in it stays in it.
 * @param database - The service's tables, in a transaction.
 * @param group - The group.
 * @param users - The users, at most 500.
 * @param now - The time they joined.
 */
export async function addMembers(
  database: ServiceTables,
  group: string,
  users: readonly string[],
  now: Date,
): Promise<void> {
  const stored = await database
    .transaction(async (tables) => {
      const present = await tables.memberships.findMany({
        where: { group, userId: { $in: users } },
        limit: users.length,
      });
      const members = new Set(present.map(({ userId }) => userId));
      const missing = users.filter((userId) => !members.has(userId));
      await tables.memberships.insertMany({
        data: missing.map((userId) => ({ userId, group, createdAt: now })),
      });
      return true;
    })
    .catch((cause: unknown) => {
      if (!isWriteConflict(cause)) throw cause;
      return false;
    });
  if (stored) return;

  // Another call added one of them at the same moment. In one order for every call, so that two
  // with the same users never wait for each other.
  for (const userId of [...users].sort())
    await database.memberships.upsert({
      where: { userId, group },
      create: { userId, group, createdAt: now },
      update: {},
    });
}

/**
 * The groups of a user.
 * @param database - The service's tables.
 * @param userId - The user.
 * @returns The names, in order.
 */
export async function groupsOf(
  database: Pick<ServiceTables, "memberships">,
  userId: string,
): Promise<readonly string[]> {
  const rows = await everyRow((page) =>
    database.memberships.findMany({ where: { userId }, orderBy: { group: "asc" }, ...page }),
  );
  return rows.map(({ group }) => group);
}

/**
 * The groups a provider may have a device of a user in: those of the user, and those the user is
 * being taken out of. A device that registered while such a removal ran is not in its row, and one
 * that is gone before the worker reads the devices again would be in no call.
 * @param database - The service's tables.
 * @param userId - The user the device goes from.
 * @returns The names, each once.
 */
export async function groupsToLeave(
  database: Pick<ServiceTables, "deliveries" | "memberships">,
  userId: string,
): Promise<readonly string[]> {
  const present = await groupsOf(database, userId);
  // Read second: a removal that commits in between was still a membership in the first read.
  const leaves = await everyRow((page) =>
    database.deliveries.findMany({
      where: { userId, kind: "leave", state: { $in: UNFINISHED } },
      orderBy: { id: "asc" },
      ...page,
    }),
  );
  const left = leaves.flatMap(({ target }) => {
    const change = syncTargetOf(target);
    return change?.step === "user" ? [change.group] : [];
  });
  return [...new Set([...present, ...left])];
}
