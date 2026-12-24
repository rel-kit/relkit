/**
 * Reads the service capabilities the context registry types: the database services of
 * `relkit/database` and other specialized services.
 */
import type { ExtractedDescriptor } from "./discovery/extract.js";

/**
 * Recognizes a database service of `relkit/database`.
 * @param entry - Extracted descriptor.
 * @param isDefault - Whether only the default service matches.
 * @returns True for a database service.
 */
export function isDatabaseService(entry: ExtractedDescriptor, isDefault = false): boolean {
  return hasCapability(entry, "database", isDefault);
}

/**
 * Checks a specialized service capability marker.
 * @param entry - Validated entry to project.
 * @param kind - Descriptor or syntax category.
 * @param isDefault - Whether only a default service matches.
 * @returns True when the descriptor requires the selected context capability.
 */
export function hasCapability(
  entry: ExtractedDescriptor,
  kind: string,
  isDefault = false,
): boolean {
  const metadata = entry.descriptor.kind === "service" ? entry.descriptor.metadata : undefined;
  const capability = isRecord(metadata) ? metadata.capability : undefined;
  if (!isRecord(capability) || capability.kind !== kind) return false;
  return !isDefault || capability.default === true;
}

/**
 * Tells whether the application declares a `providers` entry that serves a capability.
 * @param entry - Extracted application descriptor.
 * @param capability - The capability, such as `push`.
 * @returns True when its normalized metadata holds such an entry.
 */
export function hasProviderEntry(
  entry: ExtractedDescriptor,
  capability: "email" | "push",
): boolean {
  const metadata = entry.descriptor.metadata;
  const normalized = isRecord(metadata) ? metadata[capability] : undefined;
  return (
    isRecord(normalized) &&
    normalized.kind === "normalized-provider-profiles" &&
    isRecord(normalized.profiles) &&
    Object.keys(normalized.profiles).length > 0
  );
}

/**
 * Recognizes nonnull nonarray objects for metadata inspection.
 * @param value - Declared metadata inspected without coercion.
 * @returns True for a nonnull, nonarray metadata object.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
