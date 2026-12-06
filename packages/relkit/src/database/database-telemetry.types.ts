/**
 * The settings and sinks of a database service's telemetry. `telemetry.database` of `defineApp`
 * supplies the settings; the generated server supplies the Effect instrumentation (loggers and the
 * metric registry), the log writer of slow-query records and the diagnostic sink. Every field is
 * optional, so a service opened by a test records spans and nothing else.
 */
import type { Context } from "effect";

/** Statement capture: `"text"` records each statement's text as an event, `"off"` records none. */
export type DatabaseStatementCapture = "off" | "text";

/** `telemetry.database` of `defineApp`. */
export interface DatabaseTelemetryConfig {
  /** Whether statements are recorded as events on the database span; `"text"` by default. */
  readonly statements?: DatabaseStatementCapture;
  /** A statement at least this slow, in milliseconds, writes a `warn` record; 200 by default. */
  readonly slowQueryMs?: number;
  /** The statements one span keeps; the rest are counted as dropped. 50 by default. */
  readonly maxStatementsPerSpan?: number;
  /** An invocation transaction open past this, in milliseconds, is reported; 5000 by default. */
  readonly longTransactionMs?: number;
}

/** The settings with their defaults applied. */
export type DatabaseTelemetrySettings = Required<DatabaseTelemetryConfig>;

/** A record the database telemetry writes through the application's logger. */
export interface DatabaseTelemetryRecord {
  /** `warn` for a slow statement or a diagnostic. */
  readonly level: "warn" | "info";
  /** What happened: statement text and timing, never a parameter value. */
  readonly message: string;
  /** Bounded fields: the code, the entity, the duration and the trace of the statement. */
  readonly fields: Readonly<Record<string, string | number>>;
}

/** How a database service records telemetry. */
export interface DatabaseTelemetryOptions {
  /** `telemetry.database` of the application. */
  readonly settings?: DatabaseTelemetryConfig;
  /** The Effect services the execution metrics and logs go to; empty when left out. */
  readonly instrumentation?: Context.Context<never>;
  /** Writes slow-query records and diagnostics, linked to the active trace. */
  readonly log?: (record: DatabaseTelemetryRecord) => void;
  /** Whether parameter types are recorded with each statement (`development-redacted` mode). */
  readonly parameters?: boolean;
}

/** The telemetry of one open database service. */
export interface DatabaseTelemetry {
  /** The `database` entry key: `relkit.database.profile`. */
  readonly profile: string;
  /** The dialect, for `db.system.name`. */
  readonly system: "sqlite" | "postgresql" | "mysql";
  /** The settings with their defaults. */
  readonly settings: DatabaseTelemetrySettings;
  /** The Effect services of the execution metrics. */
  readonly instrumentation: Context.Context<never>;
  /** The record writer, when the runtime gave one. */
  readonly log?: (record: DatabaseTelemetryRecord) => void;
  /** Whether parameter types are recorded. */
  readonly parameters: boolean;
}

/** One repository call as the telemetry sees it. */
export interface DatabaseCall {
  /** The method name, such as `findMany`, `insertMany` or a custom method. */
  readonly method: string;
  /** The entity name; left out for `database.query` and `transaction`. */
  readonly entity?: string;
  /** Whether the method is a built-in one; custom methods are labelled `extension`. */
  readonly builtIn: boolean;
  /** A label shown with the call's statements. */
  readonly label?: string;
}
