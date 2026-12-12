import type { EnvDefinition, EnvShape } from "../config/index.js";
import type { DescriptorBase, DescriptorMetadata } from "../contracts/index.js";
import type { TelemetryConfiguration, TelemetryExporterMap } from "../observability/telemetry.js";
import type { InspectorConfig, ServerConfig } from "./app-config.types.js";
import type {
  AppEntries,
  AppEntryCheck,
  ConnectionNamesOf,
  NormalizedAppProviderDefaults,
  NormalizedProviders,
} from "./app-provider.types.js";
import type { RemovedOption } from "../contracts/index.js";

export type { ApiDocsConfig, ServerConfig, InspectorConfig } from "./app-config.types.js";
export type {
  AppEntries,
  AppEntry,
  AppEntryCheck,
  AppEntryInput,
  AppEntryMap,
  AppProviderCapability,
  ApplicationConnectionsOf,
  ConnectionNamesOf,
  EntryRoles,
  NamedEntriesRequired,
  NormalizedAppProviderDefaults,
  NormalizedProviders,
} from "./app-provider.types.js";
/** Application telemetry settings parameterized by exporters.
 * @example const telemetry: AppTelemetryConfig = { redaction: { mode: "off" } };
 */
export interface AppTelemetryConfig<
  Exporters extends TelemetryExporterMap = TelemetryExporterMap,
> extends TelemetryConfiguration<Exporters> {
  /** Which signals are recorded; all of them when omitted. */
  readonly capture?: NonNullable<TelemetryConfiguration<Exporters>["capture"]>;
  /** How recorded payloads are redacted, and the largest payload kept. */
  readonly redaction?: NonNullable<TelemetryConfiguration<Exporters>["redaction"]>;
  /** Limits of the local store: records, age and bytes. */
  readonly localRetention?: NonNullable<TelemetryConfiguration<Exporters>["localRetention"]>;
  /** Share of traces and lowest log level sent to exporters. */
  readonly exportSampling?: NonNullable<TelemetryConfiguration<Exporters>["exportSampling"]>;
  /** Exporters by name, such as `otlp()` or `sentry()`. */
  readonly exporters?: Exporters;
  /**
   * Statements, slow queries and long transactions of `relkit/database` services:
   * `{ statements: "text", slowQueryMs: 200, maxStatementsPerSpan: 50, longTransactionMs: 5000 }`
   * when left out.
   */
  readonly database?: NonNullable<TelemetryConfiguration<Exporters>["database"]>;
}

/** Opt-in `relkit check` rules.
 * @example const check: AppCheckConfig = { unusedErrors: true };
 */
export interface AppCheckConfig {
  /** Warn when a function declares an error that its handler never raises. Defaults to `false`. */
  readonly unusedErrors?: boolean;
}

/** Authored application topology and runtime settings.
 * @example const options: DefineAppOptions<{}, AppEntries> = { env: defineEnv({}) };
 */
export type DefineAppOptions<
  Shape extends EnvShape,
  Entries extends AppEntries,
  Exporters extends TelemetryExporterMap = TelemetryExporterMap,
> = DescriptorMetadata & {
  /** Stable name of the application in graphs and telemetry. */
  readonly id?: string;
  /** The environment contract from `defineEnv`; handlers read it as `context.env`. */
  readonly env: EnvDefinition<Shape>;
  /** Databases by name: `postgres()` also runs jobs, schedules and durable events. The entry
   * `default` reads `DATABASE_URL`; another key reads `<KEY>_DATABASE_URL`, then `DATABASE_URL`.
   * The key is the name RelKit stores jobs and events under. */
  readonly database?: Entries["database"] &
    AppEntryCheck<Entries["database"], "database", "postgres()">;
  /** `redis()` entries by name: caches, realtime channels and agent state. The entry `default` reads
   * `REDIS_URL`; another key reads `<KEY>_REDIS_URL`, then `REDIS_URL`. */
  readonly cache?: Entries["cache"] & AppEntryCheck<Entries["cache"], "cache", "redis()">;
  /** Object storage by name, for buckets. The entry `default` reads `S3_*`; another key reads
   * `<KEY>_S3_*`, then `S3_*`. */
  readonly storage?: Entries["storage"] & AppEntryCheck<Entries["storage"], "storage", "s3()">;
  /** Job services, such as `inngest()`, models, such as `langchainModel()`, and email services,
   * such as `resend()`, by name. They read their own variable names, with no key prefix. */
  readonly providers?: Entries["providers"] &
    AppEntryCheck<Entries["providers"], "providers", "inngest()">;
  /** Removed: buckets use `storage`. */
  readonly bucket?: RemovedOption<"bucket", "storage: { default: s3() }">;
  /** Removed: jobs use a Postgres `database` entry or a job service in `providers`. */
  readonly jobs?: RemovedOption<
    "jobs",
    "database: { default: postgres() }, or a job service in providers"
  >;
  /** Removed: events use a Postgres `database` entry. */
  readonly event?: RemovedOption<"event", "database: { default: postgres() }">;
  /** Removed: channels use `cache`. */
  readonly realtime?: RemovedOption<"realtime", "cache: { default: redis() }">;
  /** Removed: agent state uses `cache`. */
  readonly "agent-state"?: RemovedOption<"agent-state", "cache: { default: redis() }">;
  /** Removed: models are entries of `providers`. */
  readonly model?: RemovedOption<"model", "providers: { default: langchainModel({ … }) }">;
  /** Not a key: email services are entries of `providers`, such as `providers: { email: resend() }`. */
  readonly email?: RemovedOption<"email", "providers: { email: resend() }">;
  /** Removed: a feature uses the entry `default`, or the only one; name another with `connection`. */
  readonly defaults?: RemovedOption<"defaults", "the entry default, or connection on the feature">;
  /** Redaction, local retention, sampling and exporters of telemetry. */
  readonly telemetry?: AppTelemetryConfig<Exporters>;
  /** The HTTP server: port, body limit, API reference, MCP and startup hook. */
  readonly server?: ServerConfig;
  /** The development Inspector's bridge; off unless `enabled` is `true`. `true` equals
   * `{ enabled: true }`. */
  readonly inspector?: InspectorConfig | true;
  /** Removed: no deploy targets are left; `relkit docker` writes the image files. */
  readonly deployment?: RemovedOption<"deployment", "relkit docker">;
  /** Opt-in rules of `relkit check`. */
  readonly check?: AppCheckConfig;
};

/** Immutable normalized application descriptor returned by `defineApp`. The entries are
 * normalized into capability profiles named by their keys.
 * @example const descriptor: ApplicationDescriptor = defineApp({ env: defineEnv({}) });
 */
export type ApplicationDescriptor<
  Shape extends EnvShape = EnvShape,
  Entries extends AppEntries = AppEntries,
  Exporters extends TelemetryExporterMap = TelemetryExporterMap,
> = DescriptorBase<"app", string> &
  NormalizedProviders & {
    readonly env: EnvDefinition<Shape>;
    /** The profile a feature that names none uses, per capability. */
    readonly defaults: NormalizedAppProviderDefaults;
    /** The capabilities each entry serves, by `defineApp` key and entry key. */
    readonly entries: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
    readonly telemetry?: AppTelemetryConfig<Exporters>;
    readonly server?: ServerConfig;
    readonly inspector?: InspectorConfig;
    readonly check?: AppCheckConfig;
    /** Type only: the entry names per kind of feature, for the generated registry. */
    readonly "~connections"?: ConnectionNamesOf<Entries>;
    /** Type only: the entries as authored, so the generated registry can read what each entry's
     * adapter declares, such as the capabilities of an email adapter. It has no value at run time. */
    readonly "~entries"?: Entries;
  };
