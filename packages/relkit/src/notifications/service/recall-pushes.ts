/** What becomes of the pushes of a notification that is taken back (design D26). */
import type { CancelReceipt } from "../client.types.js";
import type { ServiceTables } from "./context.js";
import { storeCalls } from "./group-calls.js";
import { MAX_ROWS } from "./row-pages.js";
import { entriesWith } from "./synced-entries.js";

/**
 * Stops the pushes that have not left and asks the providers for those that have.
 * @param database - The service's tables, in the transaction that removed the inbox row.
 * @param settings - What the mounting call keeps for the service.
 * @param itemId - The notification's ID.
 * @param now - The time it was taken back.
 * @returns How many were stopped, are asked for, and cannot be taken back.
 */
export async function recallPushes(
  database: ServiceTables,
  settings: object | undefined,
  itemId: string,
  now: Date,
): Promise<CancelReceipt["push"]> {
  const { deliveries } = database;
  const pushes = { itemId, kind: "push" as const };
  const taken = { state: "cancelled" as const, finishedAt: now, message: null, target: null };
  const stopped = await deliveries.updateMany({
    where: { ...pushes, state: "pending" },
    data: { ...taken, lastError: "It was cancelled before it left." },
  });
  // A call that runs is not awaited. Its row says so, so that no other call follows it, and keeps
  // its lease, by which the worker writes the provider's ID.
  await deliveries.updateMany({
    where: { ...pushes, state: "sending" },
    data: { ...taken, lastError: "It was cancelled while it left." },
  });

  // A notification has a push for each of 20 devices at most.
  const rows = await deliveries.findMany({ where: pushes, limit: MAX_ROWS });
  const left = rows.filter(
    ({ state, leaseOwner }) =>
      // On MySQL a push that left during this transaction is still read as it was before.
      state === "sent" ||
      state === "sending" ||
      state === "pending" ||
      (state === "cancelled" && leaseOwner !== null),
  );
  const recalls = new Set(entriesWith(settings, "cancel").map(({ key }) => key));
  const recalled = left.filter(
    ({ connection, state, providerId }) =>
      recalls.has(connection) && (state !== "sent" || providerId !== null),
  );
  await storeCalls(
    database,
    recalled.map(({ id, userId, connection, providerId }) => ({
      kind: "cancel" as const,
      userId,
      connection,
      target: { step: "cancel" as const, deliveryId: id, providerId },
    })),
    now,
  );
  return { stopped, recalling: recalled.length, sent: left.length - recalled.length };
}
