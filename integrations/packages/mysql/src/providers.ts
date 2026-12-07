/**
 * Authoring entry for MySQL. `mysql()` is a `database` entry of `defineApp` that a database service
 * of `relkit/database` opens with MikroORM's MySQL driver. It runs no jobs or events; an application
 * that needs them adds a `postgres()` entry beside it. It validates options and serializes
 * connection and behavior data only; the generated server opens the pool when a service needs it.
 */
import { replicaOptions } from "./replicas.js";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderBehavior,
  defineProviderCapability,
  isBindingValueRef,
  type ProviderAdapter,
} from "relkit/provider";
import type { MysqlOptions, MysqlUrlInput } from "./providers.types.js";
export type * from "./providers.types.js";

const database = defineProviderCapability("database");
const integration = defineIntegrationReference("mysql");
const connectionContract = defineConnectionContract({
  url: { required: true, sensitive: true, authoredValue: "fallback" },
});
const KEYS = new Set(["url", "pool", "replicas", "replicaWaitMs"]);

/** The MySQL entry of `defineApp`. */
export type MysqlAdapter = ProviderAdapter<typeof database, "mysql">;

/**
 * Declares a MySQL `database` entry for the database service.
 * @param options - The URL, when it is not read from `MYSQL_URL`, and the pool size.
 * @returns The `database` entry.
 * @throws TypeError for an unknown option, a URL that is not `mysql:`, or an invalid pool size.
 * @example
 * ```ts
 * import { mysql } from "@relkit/mysql";
 * // In relkit.config.ts: defineApp({ env, database: { default: mysql() } })
 * const database = { default: mysql({ pool: { max: 5 } }) };
 * ```
 * @category Database
 * @since 0.13.0
 */
export function mysql(options: MysqlOptions = {}): MysqlAdapter {
  assertRecord(options, "mysql");
  for (const key of Object.keys(options))
    if (!KEYS.has(key)) throw new TypeError(`Unknown mysql option ${key}`);
  const pool = poolOptions(options.pool);
  return defineProviderAdapter({
    integration,
    capability: database,
    adapterId: "mysql",
    connectionContract,
    connection: options.url === undefined ? {} : { url: url(options.url) },
    behavior: defineProviderBehavior({
      ...(pool === undefined ? {} : { pool }),
      ...replicaOptions(options.replicas, url, options.replicaWaitMs),
    }),
    variables: { url: { name: "MYSQL_URL", type: "secret-string" } },
  }) as unknown as MysqlAdapter;
}

/**
 * Validates the database service's pool size.
 * @param pool - Authored pool options.
 * @returns The pool record, or undefined when it is not set.
 */
function poolOptions(pool: MysqlOptions["pool"]): { readonly max: number } | undefined {
  if (pool === undefined) return undefined;
  assertRecord(pool, "mysql pool");
  for (const key of Object.keys(pool))
    if (key !== "max") throw new TypeError(`Unknown mysql pool option ${key}`);
  if (pool.max === undefined) return undefined;
  if (!Number.isSafeInteger(pool.max) || pool.max < 1)
    throw new TypeError("mysql pool max must be a positive integer");
  return { max: pool.max };
}

/**
 * Rejects a value that is not a plain object.
 * @param value - Authored value.
 * @param name - Option name used in the message.
 */
function assertRecord(value: unknown, name: string): void {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError(`${name} options must be an object`);
}

/**
 * Accepts a binding reference or a `mysql:` URL.
 * @param input - Authored URL or binding.
 * @returns The binding, or the normalized URL text.
 */
function url(input: MysqlUrlInput): MysqlUrlInput {
  if (isBindingValueRef(input)) return input;
  const parsed = new URL(input);
  if (parsed.protocol !== "mysql:") throw new TypeError("MySQL url must use the mysql protocol");
  return parsed.toString();
}
