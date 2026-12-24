/**
 * `relkit check` for `channels.push.provider` (design D21, Labs): a field that says who gets the
 * message, or that the adapter sets itself, is refused. A function of the input is checked when the
 * notification is sent, since only then its fields are known.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { pushOf } from "../normalize-graph-app.js";
import type { NormalizedDescriptor } from "../normalize-types.js";
import { isRecord } from "../normalize-utils-values.js";
import { pushEntryBehaviorOf, type PushEntryBehavior } from "./push-entry-behavior.js";

/**
 * The diagnostics of provider fields that RelKit sets, for every notification.
 * @param descriptors - Normalized descriptors, the application among them.
 * @returns One error per field, at the notification.
 * @experimental Notifications are Labs and can change in any release.
 */
export function notificationProviderDiagnostics(
  descriptors: readonly NormalizedDescriptor[],
): readonly Diagnostic[] {
  const application = descriptors.find((entry) => entry.kind === "app")?.value;
  return descriptors
    .filter((entry) => entry.kind === "notification")
    .flatMap((entry) => {
      const provider = pushOf(entry.value)?.["provider"];
      const selected = pushEntryBehaviorOf(application, entry);
      if (!isRecord(provider) || selected === undefined) return [];
      return ownedFieldsOf(selected)
        .filter((field) => Object.hasOwn(provider, field))
        .map((field) =>
          createDiagnostic({
            code: "RELKIT_NOTIFICATION_PROVIDER_OPTION",
            severity: "error",
            message: `${entry.id} writes ${field} in channels.push.provider, and RelKit sets that field of providers.push.${selected.entry}.`,
            suggestion: `Remove ${field} from provider. Say who gets the notification in \`to\` of \`send\`.`,
            location: entry.source,
          }),
        );
    });
}

/** The fields an adapter keeps for RelKit. */
function ownedFieldsOf({ behavior }: PushEntryBehavior): readonly string[] {
  const fields = behavior["ownedFields"];
  return Array.isArray(fields) ? fields.filter((field) => typeof field === "string") : [];
}
