/**
 * Authoring entry for MongoDB. `mongo()` is a `database` entry of `defineApp` that a database service
 * of `relkit/database` opens with MikroORM's MongoDB driver, on a replica set (a standalone server is
 * refused, since it cannot run transactions). It runs no jobs or events; an application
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
import type { MongoOptions, MongoUrlInput } from "./providers.types.js";
export type * from "./providers.types.js";

const database = defineProviderCapability("database");
const integration = defineIntegrationReference("mongodb");
const connectionContract = defineConnectionContract({
  url: { required: true, sensitive: true, authoredValue: "fallback" },
});
const KEYS = new Set(["url", "pool", "replicas", "replicaWaitMs"]);

/** The MongoDB entry of `defineApp`. */
export type MongoAdapter = ProviderAdapter<typeof database, "mongo">;

/**
 * Declares a MongoDB `database` entry for the database service.
 * @param options - The URL, when it is not read from `MONGO_URL`, and the pool size.
 * @returns The `database` entry.
 * @throws TypeError for an unknown option, a URL that is not `mongodb:` or `mongodb+srv:`, or an invalid pool size.
 * @example
 * ```ts
 * import { mongo } from "@relkit/mongodb";
 * // In relkit.config.ts: defineApp({ env, database: { default: mongo() } })
 * const database = { default: mongo({ pool: { max: 5 } }) };
 * ```
 * @category Database
 * @since 0.13.0
 */
export function mongo(options: MongoOptions = {}): MongoAdapter {
  assertRecord(options, "mongo");
  for (const key of Object.keys(options))
    if (!KEYS.has(key)) throw new TypeError(`Unknown mongo option ${key}`);
  const pool = poolOptions(options.pool);
  return defineProviderAdapter({
    integration,
    capability: database,
    adapterId: "mongo",
    connectionContract,
    connection: options.url === undefined ? {} : { url: url(options.url) },
    behavior: defineProviderBehavior({
      ...(pool === undefined ? {} : { pool }),
      ...replicaOptions(options.replicas, url, options.replicaWaitMs),
    }),
    variables: { url: { name: "MONGO_URL", type: "secret-string" } },
  }) as unknown as MongoAdapter;
}

/**
 * Validates the database service's pool size.
 * @param pool - Authored pool options.
 * @returns The pool record, or undefined when it is not set.
 */
function poolOptions(pool: MongoOptions["pool"]): { readonly max: number } | undefined {
  if (pool === undefined) return undefined;
  assertRecord(pool, "mongo pool");
  for (const key of Object.keys(pool))
    if (key !== "max") throw new TypeError(`Unknown mongo pool option ${key}`);
  if (pool.max === undefined) return undefined;
  if (!Number.isSafeInteger(pool.max) || pool.max < 1)
    throw new TypeError("mongo pool max must be a positive integer");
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
 * Accepts a binding reference or a `mongodb:` or `mongodb+srv:` URL.
 * @param input - Authored URL or binding.
 * @returns The binding, or the normalized URL text.
 */
function url(input: MongoUrlInput): MongoUrlInput {
  if (isBindingValueRef(input)) return input;
  const parsed = new URL(input);
  if (parsed.protocol !== "mongodb:" && parsed.protocol !== "mongodb+srv:")
    throw new TypeError("MongoDB url must use the mongodb or mongodb+srv protocol");
  return parsed.toString();
}
