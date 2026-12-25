/**
 * Removes what the service holds of a user (design D26), for an application that deletes the
 * account. For handlers: the user is its input. What a provider has to be told is stored first, and
 * those rows go as soon as it has taken them.
 */
import { s } from "../../schema/index.js";
import { mountSettingsOf } from "../../services/import-context.js";
import { wakePushWorker } from "../push-wake.js";
import { NO_USER } from "./broadcast-plan.js";
import { databaseOf, usesDatabase, type ServiceTables } from "./context.js";
import { defineServiceFunction } from "./define-service-function.js";
import { callsOfDevices, callsOfUsers, storeCalls, type SyncCall } from "./group-calls.js";
import { groupsToLeave } from "./memberships.js";
import { MAX_ROWS } from "./row-pages.js";
import { entriesWith } from "./synced-entries.js";
import type { UserDevice } from "./user-devices.js";

export const removeUser = defineServiceFunction({
  description: "Removes everything the service holds of a user. For handlers alone.",
  input: s.object({ userId: s.string().min(1) }),
  output: s.object({}),
  dependencies: usesDatabase,
  handler: async ({ userId }, context) => {
    const settings = mountSettingsOf(context);
    const now = context.time.now();
    await databaseOf(context).transaction(async (database) => {
      const { devices, groups } = await heldOf(database, userId);
      await removeRows(database, userId);
      await storeCalls(database, goodbyesOf(settings, userId, devices, groups), now);
    });
    wakePushWorker(settings);
    return {};
  },
});

/**
 * The devices and the groups of a user. Written first, because a transaction of MySQL that has read
 * before reads only the rows of that time and those it wrote itself.
 */
async function heldOf(database: ServiceTables, userId: string) {
  const passed = new Date(0);
  await database.devices.updateMany({ where: { userId }, data: { lastSeenAt: passed } });
  await database.memberships.updateMany({ where: { userId }, data: { createdAt: passed } });
  const devices = await database.devices.findMany({ where: { userId }, limit: MAX_ROWS });
  return { devices, groups: await groupsToLeave(database, userId) };
}

async function removeRows(database: ServiceTables, userId: string): Promise<void> {
  // These still have to reach the provider, or are on their way and must stay visible to the calls
  // that wait for them. Without the user's ID they are no one's.
  await database.deliveries.updateMany({
    where: {
      userId,
      $or: [
        { kind: { $in: ["leave", "cancel"] }, state: "pending" },
        { kind: { $in: ["join", "leave", "cancel"] }, state: "sending" },
      ],
    },
    data: { userId: NO_USER },
  });
  const where = { userId };
  await database.deliveries.deleteMany({ where });
  await database.items.deleteMany({ where });
  await database.devices.deleteMany({ where });
  await database.preferences.deleteMany({ where });
  await database.memberships.deleteMany({ where });
}

/** What each provider is told: the devices leave the groups, and it forgets the user. */
function goodbyesOf(
  settings: object | undefined,
  userId: string,
  devices: readonly UserDevice[],
  groups: readonly string[],
): readonly SyncCall[] {
  const keepGroups = entriesWith(settings, "groups");
  // A provider that forgets the user forgets the groups with it.
  const keepUser = keepGroups.filter(({ behavior }) => behavior.forget !== true);
  const none = new Map<string, never[]>();
  const calls: readonly SyncCall[] = [
    ...callsOfDevices(
      keepGroups,
      "leave",
      devices.map((device) => ({ device, groups })),
    ),
    // For a provider that sends to devices, those that registered while this ran: only the worker,
    // which reads them once this has committed, can see them.
    ...groups.flatMap((group) =>
      callsOfUsers(keepUser, { kind: "leave", group, users: [userId], devices: none }),
    ),
    ...entriesWith(settings, "forget").map((entry) => ({
      kind: "forget" as const,
      userId,
      connection: entry.key,
      target: { step: "forget" as const, userId },
    })),
  ];
  return calls.map(({ target, ...call }) => ({ ...call, target: { ...target, erase: true } }));
}
