/** The lines of the notifications worker (Labs, design D8). None holds a text, an address or a user. */
import { Cause, Effect } from "effect";
import { DeliveryStoreError } from "./statement.js";
import type { ClaimedDelivery, DeliveryRow } from "./delivery.types.js";
import { CONNECTION_PAUSE_MS } from "./limits.js";

/**
 * Says that a provider refused an entry itself, not one push.
 * @param connection - The entry's key.
 * @returns The log.
 */
export const logConnectionRefused = (connection: string) =>
  Effect.logError(
    `RELKIT_NOTIFICATION_CONNECTION_REFUSED: The provider of providers.push.${connection} refused its credentials or its settings. Its pushes wait until their ttl passes, and RelKit tries again in ${CONNECTION_PAUSE_MS / 60_000} minutes. Check the entry's variables and what its key may do at the provider, then restart the server.`,
  ).pipe(Effect.annotateLogs({ code: "RELKIT_NOTIFICATION_CONNECTION_REFUSED", connection }));

/**
 * Says that a provider did not take a change, so that the owner can make it again. A failed push has
 * no line: it is worth nothing by then.
 * @param delivery - The call.
 * @param failure - The group of a member, and the reason without what it quoted of a user.
 * @returns The log.
 */
export const logSyncFailed = (
  { id, kind, connection }: Pick<DeliveryRow, "id" | "kind" | "connection">,
  { group, reason }: { readonly group?: string | undefined; readonly reason: string | null },
) => {
  const what = group === undefined ? `A ${kind}` : `A ${kind} of the group ${group}`;
  return Effect.logError(
    `RELKIT_NOTIFICATION_SYNC_FAILED: ${what} did not reach the provider of providers.push.${connection}, and RelKit does not try again: ${reason ?? "it gave no reason."}`,
  ).pipe(
    Effect.annotateLogs({
      code: "RELKIT_NOTIFICATION_SYNC_FAILED",
      connection,
      delivery: id,
      kind,
      ...(group === undefined ? {} : { group }),
    }),
  );
};

/**
 * Says once that the links of an entry's pushes open nothing.
 * @param connection - The entry's key.
 * @returns The log.
 */
export const logUrlLost = (connection: string) =>
  Effect.logWarning(
    `A push has a path as its url, and providers.push.${connection} has no appUrl to open it under, so it opens no page. Set appUrl to your application's address.`,
  ).pipe(Effect.annotateLogs({ connection }));

/**
 * Says that the worker waits for the database.
 * @param error - The statement that failed.
 * @returns The log.
 */
export const logDatabaseAway = ({ operation, code }: DeliveryStoreError) =>
  Effect.logWarning(
    "The notifications worker could not use the database. Check that the database is running. The worker tries again until it can.",
  ).pipe(Effect.annotateLogs({ operation, code }));

/**
 * Says that old rows stay until the next hour.
 * @param error - The statement that failed.
 * @returns The log.
 */
export const logPruningFailed = ({ operation, code }: DeliveryStoreError) =>
  Effect.logWarning(
    "RelKit could not remove old rows of the notifications service. It tries again within the hour.",
  ).pipe(Effect.annotateLogs({ operation, code }));

/**
 * Says that a delivery did not finish; it is taken again when its lease ends.
 * @param delivery - The delivery.
 * @param cause - What went wrong, of which only the kind is said.
 * @returns The log.
 */
export const logDeliveryFault = (
  { id }: ClaimedDelivery,
  cause: Cause.Cause<DeliveryStoreError>,
) => {
  const fault = Cause.squash(cause);
  const code = fault instanceof DeliveryStoreError ? fault.code : "unknown";
  return Effect.logWarning(
    "A notification delivery did not finish. RelKit tries it again within a minute.",
  ).pipe(Effect.annotateLogs({ delivery: id, code }));
};
