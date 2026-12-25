/**
 * The audience of a broadcast as it leaves over the bridge (Labs, design D16). One of the provider's
 * own can list single devices, and its adapter says in which fields.
 */
import type { ConfiguredPushEntry } from "../notifications/configured-push.js";
import { redactNamedFields } from "../observability/redaction.js";
import type { InspectorNotificationDelivery } from "./notification-actions.types.js";
import { safeJson } from "./shared.js";

/**
 * Hides the addresses of devices in an audience.
 * @param audience - The audience as it is stored.
 * @param entries - The push entries of the application.
 * @param key - The key of the entry it is sent through.
 * @returns The group, or the provider's audience without addresses and secrets. A delivery can wait
 * for an entry that was renamed or removed: nothing says which fields are addresses then, so the
 * whole audience is hidden.
 */
export function shownAudience(
  audience: { readonly group?: unknown; readonly provider?: unknown },
  entries: readonly ConfiguredPushEntry[],
  key: string | null,
): NonNullable<InspectorNotificationDelivery["to"]> {
  if (typeof audience.group === "string") return { group: audience.group };
  const entry = entries.find((configured) => configured.key === key);
  if (entry === undefined) return { provider: "[REDACTED]" };
  const addressFields = entry.behavior.audiences?.addressFields ?? [];
  return { provider: safeJson(redactNamedFields(audience.provider, addressFields)) };
}
