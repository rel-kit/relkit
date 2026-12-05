/**
 * Reads the service capabilities the context registry types: the database services, `relkit/database`'s
 * and, until it is removed, the Drizzle service with its `tables`, and other specialized services.
 */
import type { ExtractedDescriptor } from "./discovery/extract.js";

/**
 * Recognizes a database service: `relkit/database`'s, or the Drizzle service until it is removed.
 * @param entry - Extracted descriptor.
 * @param isDefault - Whether only the default service matches.
 * @returns True for a database service.
 */
export function isDatabaseService(entry: ExtractedDescriptor, isDefault = false): boolean {
  return hasCapability(entry, "database", isDefault);
}

/**
 * Recognizes the Drizzle service, whose database capability lists `tables`, until it is removed.
 * @param entry - Extracted descriptor.
 * @returns True for a Drizzle service.
 */
export function isDrizzleService(entry: ExtractedDescriptor): boolean {
  const metadata = entry.descriptor.kind === "service" ? entry.descriptor.metadata : undefined;
  return (
    isRecord(metadata) && isRecord(metadata.capability) && Array.isArray(metadata.capability.tables)
  );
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
 * Recognizes nonnull nonarray objects for metadata inspection.
 * @param value - Declared metadata inspected without coercion.
 * @returns True for a nonnull, nonarray metadata object.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
