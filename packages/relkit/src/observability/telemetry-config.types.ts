import type { LogLevel, ObservabilitySignal } from "./model.js";
import type { RedactionPolicy } from "./redaction.types.js";
import type { TELEMETRY_EXPORTER_PROTOCOL_VERSION } from "./telemetry-config.js";

/** Static identity and configuration for one telemetry exporter. */
export interface TelemetryExporterDescriptor<
  IntegrationId extends string = string,
  AdapterId extends string = string,
  Configuration extends object = object,
> {
  readonly kind: "telemetry-exporter";
  readonly protocolVersion: typeof TELEMETRY_EXPORTER_PROTOCOL_VERSION;
  readonly integrationId: IntegrationId;
  readonly adapterId: AdapterId;
  readonly configuration: Configuration;
}

/** Exporter names mapped to their static descriptors. */
export type TelemetryExporterMap = Readonly<
  Record<string, TelemetryExporterDescriptor<string, string, object>>
>;

/** Captured record signals, or all signals when omitted. */
export interface TelemetryCapturePolicy {
  readonly signals?: readonly ObservabilitySignal[];
}

/** Bounds for local observability retention. */
export interface TelemetryLocalRetentionPolicy {
  readonly maxRecords?: number;
  readonly maxAgeMs?: number;
  readonly maxBytes?: number;
  readonly maxEntries?: number;
}

/** Sampling rate and minimum log severity for external export. */
export interface TelemetryExportSamplingPolicy {
  readonly traceRate?: number;
  readonly minimumLogLevel?: LogLevel;
}

/** Database telemetry of `relkit/database` services, `telemetry.database` of `defineApp`. */
export interface DatabaseTelemetryPolicy {
  /** Whether each statement is recorded as an event on its database span; `"text"` by default. */
  readonly statements?: "off" | "text";
  /** A statement at least this slow, in milliseconds, writes a `warn` record; 200 by default. */
  readonly slowQueryMs?: number;
  /** The statements one span keeps, 0 to 1000; the rest are counted as dropped. 50 by default. */
  readonly maxStatementsPerSpan?: number;
  /** An invocation transaction open past this, in milliseconds, is reported; 5000 by default. */
  readonly longTransactionMs?: number;
}

/** Capture, redaction, storage, sampling, and exporter configuration. */
export interface TelemetryConfiguration<
  Exporters extends TelemetryExporterMap = TelemetryExporterMap,
> {
  /** Which signals are recorded; all of them when omitted. */
  readonly capture?: TelemetryCapturePolicy;
  /** How recorded payloads are redacted, and the largest payload kept. */
  readonly redaction?: RedactionPolicy;
  /** Limits of the local store: records, age and bytes. */
  readonly localRetention?: TelemetryLocalRetentionPolicy;
  /** Share of traces and lowest log level sent to exporters. */
  readonly exportSampling?: TelemetryExportSamplingPolicy;
  /** Exporters by name, such as `otlp()` or `sentry()`. */
  readonly exporters?: Exporters;
  /** Statements, slow queries and long transactions of `relkit/database` services. */
  readonly database?: DatabaseTelemetryPolicy;
}
