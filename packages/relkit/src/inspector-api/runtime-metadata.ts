import type { JsonValue } from "relkit/contracts";
import { isRecord, safeJson, stringValue, type ResolvedActiveGeneration } from "./shared.js";

/**
 * Projects public telemetry runtime evidence without private provider internals.
 * @param generation - Authorized active generation supplying declaration metadata and native authorities.
 * @returns Redacted runtime metadata.
 */
export function projectRuntimeMetadata(
  generation: ResolvedActiveGeneration,
): Record<string, JsonValue> {
  const telemetry = projectTelemetry(generation.telemetry);
  return telemetry === undefined ? {} : { telemetry };
}

/**
 * Selects telemetry state, bounded counters and declared exporter metadata.
 * @param value - Candidate metadata value, checked before selecting public fields.
 * @returns Public telemetry evidence without credentials or endpoints.
 */
function projectTelemetry(value: unknown): JsonValue | undefined {
  if (!isRecord(value)) return undefined;
  const sampling = isRecord(value.sampling) ? value.sampling : {};
  const counters = isRecord(value.counters) ? value.counters : {};
  const exporters = Array.isArray(value.exporters) ? value.exporters : [];
  return safeJson({
    sampling: {
      traceRate: rate(sampling.traceRate) ?? 1,
      minimumLogLevel: logLevel(sampling.minimumLogLevel) ?? "info",
      errors: "always",
      diagnostics: "always",
    },
    counters: numericFields(counters),
    exporters: exporters.flatMap((entry) => safeExporter(entry)).sort(byName),
  });
}

/**
 * Selects safe exporter identity and admission metadata.
 * @param value - Candidate metadata value, checked before selecting public fields.
 * @returns Redacted public exporter evidence.
 */
function safeExporter(value: unknown): Record<string, unknown>[] {
  if (!isRecord(value) || stringValue(value.name) === undefined) return [];
  return [
    {
      name: value.name,
      integrationId: stringValue(value.integrationId) ?? "unknown",
      adapterId: stringValue(value.adapterId) ?? "unknown",
      healthy: value.healthy === true,
      ...numericFields(value),
    },
  ];
}

/**
 * Selects finite nonnegative counters from the declared field set.
 * @param value - Candidate metadata value, checked before selecting public fields.
 * @returns Only accepted public numeric counters.
 */
function numericFields(value: Record<string, unknown>): Record<string, number> {
  return Object.fromEntries(
    [
      "persisted",
      "streamed",
      "exportSelected",
      "sampledOut",
      "severityFiltered",
      "exportFailures",
      "exportCapacityRejections",
      "received",
      "selected",
      "exported",
      "failures",
      "queuedRecords",
      "queuedUnits",
      "droppedRecords",
      "droppedUnits",
    ].flatMap((key) =>
      nonnegative(value[key]) === undefined ? [] : [[key, nonnegative(value[key])!]],
    ),
  );
}

/**
 * Validates public telemetry sampling rates within the unit interval.
 * @param value - Candidate metadata value, checked before selecting public fields.
 * @returns An accepted sampling rate or undefined.
 */
function rate(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1
    ? value
    : undefined;
}

/**
 * Accepts only the established public severity vocabulary.
 * @param value - Candidate metadata value, checked before selecting public fields.
 * @returns A public log severity or undefined.
 */
function logLevel(value: unknown): string | undefined {
  return ["trace", "debug", "info", "warn", "error", "fatal"].includes(String(value))
    ? String(value)
    : undefined;
}

/**
 * Accepts only finite nonnegative numeric evidence.
 * @param value - Candidate metadata value, checked before selecting public fields.
 * @returns An accepted numeric value or undefined.
 */
function nonnegative(value: unknown): number | undefined {
  return Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : undefined;
}

/**
 * Orders projected metadata using its declared public name.
 * @param left - First projected value in the stable ordering.
 * @param right - Second projected value in the stable ordering.
 * @returns The stable public-name comparison result.
 */
function byName(left: Record<string, unknown>, right: Record<string, unknown>): number {
  return String(left.name).localeCompare(String(right.name));
}
