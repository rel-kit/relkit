/** What `addToGroup` and `removeFromGroup` have in common: the input, its rules and the calls. */
import { mountSettingsOf } from "../../services/import-context.js";
import { s, type InferOutput } from "../../schema/index.js";
import { groupNameProblem } from "../group-name.js";
import { wakePushWorker } from "../push-wake.js";
import { isTooLong, MAX_RECIPIENTS } from "../runtime-errors.js";
import { databaseOf, failOf, type ServiceTables } from "./context.js";
import { callsOfUsers, storeCalls } from "./group-calls.js";
import { entriesWith } from "./synced-entries.js";
import { devicesByUser } from "./user-devices.js";

/** A group, and a user or a list of users. */
export const groupInput = s.object({
  group: s.string(),
  users: s.union([s.string(), s.array(s.string())]),
});

/** Named for the registry of no application, so it is not typed as one's name. */
export const groupRefusals = ["notifications.groupNotAccepted"];

/**
 * Changes a group and stores the calls that carry it, in one transaction.
 * @param context - The context of the function.
 * @param kind - Whether the users join or leave.
 * @param input - The group and the users.
 * @param change - Writes the memberships.
 * @throws The error `groupNotAccepted` for a name, or a number of users, that cannot be used.
 */
export async function changeGroup(
  context: Parameters<typeof databaseOf>[0] & { readonly time: { readonly now: () => Date } },
  kind: "join" | "leave",
  { group, users: given }: InferOutput<typeof groupInput>,
  change: (
    database: ServiceTables,
    group: string,
    users: readonly string[],
    now: Date,
  ) => Promise<unknown>,
): Promise<void> {
  const listed = typeof given === "string" ? [given] : given;
  const problem = groupNameProblem(group) ?? usersProblem(listed);
  if (problem !== undefined) failOf(context)("notifications.groupNotAccepted", { problem });

  const users = [...new Set(listed)];
  const settings = mountSettingsOf(context);
  const entries = entriesWith(settings, "groups");
  const now = context.time.now();
  // A leave carries the addresses, for a device can be gone by the time of its call.
  const readsDevices =
    kind === "leave" && entries.some(({ behavior }) => behavior.targets === "device");
  await databaseOf(context).transaction(async (database) => {
    await change(database, group, users, now);
    const devices = readsDevices
      ? await devicesByUser(database, users)
      : new Map<string, never[]>();
    await storeCalls(database, callsOfUsers(entries, { kind, group, users, devices }), now);
  });
  if (entries.length > 0) wakePushWorker(settings);
}

function usersProblem(users: readonly string[]): string | undefined {
  if (users.length === 0 || users.length > MAX_RECIPIENTS)
    return `it got ${users.length} users, and takes 1 to ${MAX_RECIPIENTS}`;
  if (users.includes("")) return "it got a user without an ID";
  return users.some(isTooLong) ? "it got a user ID with more than 255 characters" : undefined;
}
