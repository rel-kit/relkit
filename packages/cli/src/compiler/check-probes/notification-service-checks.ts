/**
 * `relkit check` for the built-in notifications service (design D2 and D9, Labs): an application that
 * defines a notification mounts the service once, and has the sign-in its functions take the user
 * from. Read from the evaluated descriptors, so an application without either adds nothing.
 */
import { dirname } from "node:path";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { mountLabel } from "relkit/services";
import { hasCapability } from "../context-registry-capabilities.js";
import type { ExtractedDescriptor } from "../discovery/extract.js";
import type { NormalizedDescriptor } from "../normalize-types.js";
import { isRecord } from "../normalize-utils.js";

/**
 * The diagnostics of a missing, a second and a signed-out notifications service. What an exported
 * service has is an error of its own, so it asks for no service here.
 * @param extracted - Extracted descriptors.
 * @param descriptors - The same descriptors, normalized, with their names.
 * @param exported - Stored IDs of the exported services that have to do with a notification.
 * @returns One error per rule broken, and one per service after the first.
 * @experimental Notifications are Labs and can change in any release.
 */
export function notificationServiceDiagnostics(
  extracted: readonly ExtractedDescriptor[],
  descriptors: readonly NormalizedDescriptor[],
  exported: ReadonlySet<string>,
): readonly Diagnostic[] {
  const [first, ...others] = extracted.filter((entry) => mountOf(entry) !== undefined);
  if (first === undefined)
    return missingService(descriptors.filter((entry) => !exported.has(entry.domainId ?? "")));
  if (exported.has(String(mountOf(first)?.["service"]))) return [];

  const duplicates = others.map((other) =>
    createDiagnostic({
      code: "RELKIT_NOTIFICATION_SERVICE_DUPLICATE",
      severity: "error",
      message: `${folderOf(other)} and ${folderOf(first)} both mount the notifications service, and an application has one.`,
      suggestion: "Keep the one whose tables hold your data, and remove the other folder.",
      location: locationOf(other),
    }),
  );
  if (extracted.some((entry) => hasCapability(entry, "better-auth"))) return duplicates;
  return [
    ...duplicates,
    createDiagnostic({
      code: "RELKIT_NOTIFICATION_AUTH",
      severity: "error",
      message: `The ${mountLabel(String(mountOf(first)?.["service"]), "relkit")} takes the user from the session, and the application has no auth service.`,
      suggestion: "Run `relkit add auth`, or remove the notifications service.",
      location: locationOf(first),
    }),
  ];
}

/** One error for the application, at its first notification. */
function missingService(descriptors: readonly NormalizedDescriptor[]): readonly Diagnostic[] {
  const first = descriptors.find((entry) => entry.kind === "notification");
  if (first === undefined) return [];
  return [
    createDiagnostic({
      code: "RELKIT_NOTIFICATION_SERVICE_MISSING",
      severity: "error",
      message: `The application defines ${first.id} and has no notifications service to deliver it.`,
      suggestion:
        "Export `notifications = defineNotificationsService()` from `src/services/notifications/service.ts`, or let `relkit add notification` write it with its routes. Then run `relkit db migrate create` and `relkit db migrate up`.",
      location: first.source,
    }),
  ];
}

/** What the evaluator recorded of a service `defineNotificationsService` made; undefined for others. */
function mountOf(entry: ExtractedDescriptor): Readonly<Record<string, unknown>> | undefined {
  const { kind } = entry.descriptor;
  const metadata: unknown = entry.descriptor.metadata;
  const mount = kind === "service" && isRecord(metadata) ? metadata["import"] : undefined;
  return isRecord(mount) && mount["builtIn"] === true ? mount : undefined;
}

function folderOf(entry: ExtractedDescriptor): string {
  return dirname(entry.reference.module);
}

function locationOf({ source }: ExtractedDescriptor) {
  return { file: source.file, line: source.line, column: source.column };
}
