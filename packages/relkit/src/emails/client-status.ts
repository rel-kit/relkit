/** Checks the status an adapter's `get` returns: a value outside the nine states reads `unknown`. */
import type { EmailDeliveryState, EmailStatus } from "./provider.types.js";

/** The nine states `get` reports. */
export const EMAIL_DELIVERY_STATES: ReadonlySet<EmailDeliveryState> = new Set([
  "scheduled",
  "queued",
  "sent",
  "delivered",
  "bounced",
  "complained",
  "canceled",
  "failed",
  "unknown",
]);

/**
 * Normalizes an adapter's status.
 * @param status - What the adapter's `get` returned.
 * @returns The status, with `unknown` for a state outside the nine and the provider's own value
 * kept in `providerStatus`.
 */
export function statusResult(status: EmailStatus): EmailStatus {
  const state = EMAIL_DELIVERY_STATES.has(status.status) ? status.status : "unknown";
  return Object.freeze({
    id: status.id,
    status: state,
    ...(status.scheduledAt === undefined ? {} : { scheduledAt: new Date(status.scheduledAt) }),
    providerStatus: String(status.providerStatus ?? status.status),
  });
}
