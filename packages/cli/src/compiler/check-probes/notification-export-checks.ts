/**
 * `RELKIT_SERVICE_EXPORT_NOTIFICATION` (design D17, Labs): an exported service neither defines nor
 * sends a notification, and is not a notifications service. The application that imports it has the
 * users, so it decides what they are told; the package offers an event or a hook to tell them from.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { importProvenance } from "../imported-members.js";
import type { NormalizedDescriptor } from "../normalize-types.js";
import { isRecord } from "../normalize-utils-values.js";

/**
 * The names of the services of a project that an `export.ts` exports.
 * @param projectRoot - Absolute project root.
 * @param descriptors - Normalized descriptors.
 * @returns Stored IDs. The disk is read only for a service that has to do with a notification.
 * @experimental Notifications are Labs and can change in any release.
 */
export function exportedNotificationServices(
  projectRoot: string,
  descriptors: readonly NormalizedDescriptor[],
): ReadonlySet<string> {
  const touched = new Set(
    descriptors.filter((entry) => reasonOf(entry) !== undefined).map(ownerOf),
  );
  return new Set(
    descriptors
      .filter((entry) => entry.kind === "service" && touched.has(entry.id))
      .filter((entry) => existsSync(join(projectRoot, dirname(entry.source.file), "export.ts")))
      .map((entry) => entry.id),
  );
}

/**
 * The diagnostics of exported services that notify.
 * @param descriptors - Normalized descriptors.
 * @param exported - What `exportedNotificationServices` found.
 * @returns One error per notification, sender and notifications service, at its file.
 * @experimental Notifications are Labs and can change in any release.
 */
export function notificationExportDiagnostics(
  descriptors: readonly NormalizedDescriptor[],
  exported: ReadonlySet<string>,
): readonly Diagnostic[] {
  return descriptors.flatMap((entry) => {
    const reason = reasonOf(entry);
    const service = ownerOf(entry);
    if (reason === undefined || service === undefined || !exported.has(service)) return [];
    return [
      createDiagnostic({
        code: "RELKIT_SERVICE_EXPORT_NOTIFICATION",
        severity: "error",
        message: `The exported service ${service} ${reason}. The application that imports it decides what its users are told.`,
        suggestion:
          "Publish an event the application can send from, or declare a hook in `export.ts` that it implements.",
        location: entry.source,
      }),
    ];
  });
}

/** What a descriptor has to do with a notification; undefined for nothing. */
function reasonOf({ id, kind, value }: NormalizedDescriptor): string | undefined {
  if (!isRecord(value)) return undefined;
  if (kind === "notification") return `defines the notification ${id}`;
  if (kind === "service") return isBuiltInMount(value) ? "is a notifications service" : undefined;
  const dependencies = value["dependencies"];
  const listed = isRecord(dependencies) ? dependencies["notifications"] : undefined;
  return Array.isArray(listed) && listed.length > 0
    ? `sends ${listed.join(", ")} from ${id}`
    : undefined;
}

function isBuiltInMount(value: Readonly<Record<string, unknown>>): boolean {
  return importProvenance(value).import?.builtIn === true;
}

function ownerOf(entry: NormalizedDescriptor): string | undefined {
  return entry.kind === "service" ? entry.id : entry.domainId;
}
