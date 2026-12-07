/**
 * Authoring entry for the Postgres backend. `postgres()` is a `database` entry of `defineApp`; the
 * same entry runs jobs, schedules and durable events under its key. It validates options and
 * serializes connection and behavior data only; the runtime entry opens connections when the
 * application starts.
 */
import { replicaOptions } from "./replicas.js";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderBehavior,
  defineProviderCapability,
  defineProviderFeature,
  isBindingValueRef,
  type ProviderAdapter,
  type ProviderBehavior,
  type ProviderConnectionValues,
} from "relkit/provider";
import { serializeJobsServiceOptions, validateJobsServiceOptions } from "relkit/jobs";
import { postgresTables } from "./schema.js";
import type {
  PostgresConnectionOptions,
  PostgresEventOptions,
  PostgresJobOptions,
  PostgresOptions,
  PostgresUrlInput,
} from "./providers.types.js";
export type * from "./providers.types.js";

const database = defineProviderCapability("database");
const job = defineProviderCapability("job");
const event = defineProviderCapability("event");
const durable = defineProviderFeature(job, "durable");
const retryable = defineProviderFeature(job, "retryable");
const scheduling = defineProviderFeature(job, "native-scheduling");
const integration = defineIntegrationReference("postgres");
const connectionContract = defineConnectionContract({
  url: { required: true, sensitive: true, authoredValue: "fallback" },
  schema: { required: false, authoredValue: "fallback", default: "public" },
  tablePrefix: { required: false, authoredValue: "fallback", default: "relkit" },
});
const KEYS = new Set([
  "url",
  "schema",
  "tablePrefix",
  "pool",
  "replicas",
  "replicaWaitMs",
  "jobs",
  "events",
]);
const JOB_KEYS = new Set([
  ...["leaseMs", "pollIntervalMs", "limits", "workers"],
  ...["observation", "maxElapsed", "hookTimeout", "shutdownGrace"],
]);
const EVENT_KEYS = new Set(["leaseMs", "pollIntervalMs"]);

/** The Postgres entry of `defineApp`: a database that also runs jobs and durable events. */
export type PostgresAdapter = ProviderAdapter<
  typeof database,
  "postgres",
  ProviderConnectionValues,
  ProviderBehavior,
  "job" | "event"
>;
/** Integration reference of the Postgres entry. */
export const postgresIntegration = integration;
/** Connection fields of the Postgres entry and its job and event roles. */
export const postgresConnectionContract = connectionContract;

/**
 * Declares a Postgres `database` entry. RelKit's jobs, schedules and durable events run on it under
 * the entry's key. Without `url`, the entry `default` reads `DATABASE_URL`, and another key reads
 * `<KEY>_DATABASE_URL`, then `DATABASE_URL`.
 * @param options - Connection and table settings, and the timing of jobs and events.
 * @returns The `database` entry.
 * @throws TypeError for unknown options or an invalid URL, identifier or duration.
 * @example
 * ```ts
 * import { defineApp, defineEnv } from "relkit/config";
 * import { postgres } from "@relkit/postgres";
 * export default defineApp({ env: defineEnv({}), database: { default: postgres() } });
 * ```
 */
export function postgres(options: PostgresOptions = {}): PostgresAdapter {
  assertRecord(options, "postgres");
  for (const key of Object.keys(options))
    if (!KEYS.has(key)) throw new TypeError(`Unknown postgres option ${key}`);
  const jobs: PostgresJobOptions = options.jobs ?? {};
  const events: PostgresEventOptions = options.events ?? {};
  assertOptions(jobs, JOB_KEYS, "postgres jobs");
  assertOptions(events, EVENT_KEYS, "postgres events");
  postgresTables(options);
  const pool = poolOptions(options.pool);
  validateJobsServiceOptions(jobs);
  const { leaseMs: _lease, pollIntervalMs: _poll, ...common } = jobs;
  const values = connection(options);
  return defineProviderAdapter({
    integration,
    capability: database,
    adapterId: "postgres",
    connectionContract,
    connection: values,
    // The database service's pool; jobs and events keep their own pool and options.
    behavior: defineProviderBehavior({
      ...(pool === undefined ? {} : { pool }),
      ...replicaOptions(options.replicas, url, options.replicaWaitMs),
    }),
    roles: [
      {
        capability: job,
        adapterId: "postgres-job",
        behavior: defineProviderBehavior(serializeJobsServiceOptions(common, native(jobs))),
        features: [durable, retryable, scheduling],
      },
      {
        capability: event,
        adapterId: "postgres-event",
        behavior: defineProviderBehavior({ native: native(events) }),
        features: [],
      },
    ],
    variables: { url: { name: "DATABASE_URL", type: "secret-string" } },
  }) as unknown as PostgresAdapter;
}

/**
 * Validates the database service's pool size.
 * @param pool - Authored pool options.
 * @returns The pool record, or undefined when it is not set.
 */
function poolOptions(pool: PostgresOptions["pool"]): { readonly max: number } | undefined {
  if (pool === undefined) return undefined;
  assertRecord(pool, "postgres pool");
  for (const key of Object.keys(pool))
    if (key !== "max") throw new TypeError(`Unknown postgres pool option ${key}`);
  if (pool.max === undefined) return undefined;
  if (!Number.isSafeInteger(pool.max) || pool.max < 1)
    throw new TypeError("postgres pool max must be a positive integer");
  return { max: pool.max };
}

function assertRecord(value: unknown, name: string): void {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError(`${name} options must be an object`);
}

/**
 * Rejects unknown keys and invalid connection, identifier and timing values.
 * @param options - Authored options.
 * @param keys - Keys this constructor accepts.
 * @param name - Constructor name used in messages.
 */
function assertOptions(
  options: PostgresJobOptions | PostgresEventOptions,
  keys: ReadonlySet<string>,
  name: string,
): void {
  assertRecord(options, name);
  for (const key of Object.keys(options))
    if (!keys.has(key)) throw new TypeError(`Unknown ${name} option ${key}`);
  for (const [key, value] of [
    ["leaseMs", options.leaseMs],
    ["pollIntervalMs", options.pollIntervalMs],
  ] as const)
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 10))
      throw new TypeError(`${name} ${key} must be an integer of at least 10`);
}

/**
 * Builds the serialized connection record, keeping binding references intact.
 * @param options - Validated options.
 * @returns Connection values for the provider adapter.
 */
function connection(options: PostgresConnectionOptions): ProviderConnectionValues {
  return {
    ...(options.url === undefined ? {} : { url: url(options.url) }),
    ...(options.schema === undefined ? {} : { schema: options.schema }),
    ...(options.tablePrefix === undefined ? {} : { tablePrefix: options.tablePrefix }),
  };
}

/**
 * Keeps provider-specific timing in the behavior's `native` record.
 * @param options - Validated options.
 * @returns The lease and polling settings that were authored.
 */
function native(options: PostgresEventOptions) {
  return {
    ...(options.leaseMs === undefined ? {} : { leaseMs: options.leaseMs }),
    ...(options.pollIntervalMs === undefined ? {} : { pollIntervalMs: options.pollIntervalMs }),
  };
}

/**
 * Accepts a binding reference or a `postgres:`/`postgresql:` URL.
 * @param input - Authored URL or binding.
 * @returns The binding, or the normalized URL text.
 */
function url(input: PostgresUrlInput): PostgresUrlInput {
  if (isBindingValueRef(input)) return input;
  const parsed = new URL(input);
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:")
    throw new TypeError("Postgres url must use the postgres protocol");
  return parsed.toString();
}
