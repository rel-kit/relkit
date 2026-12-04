/**
 * The SQLite entry of `defineApp`'s `database` key: a file the database service opens. It runs no
 * jobs or events; an application that needs them adds a Postgres entry beside it.
 */
import { isBindingValueRef } from "../provider/binding-values.js";
import {
  defineIntegrationReference,
  defineProviderCapability,
} from "../provider/identity-builders.js";
import { defineConnectionContract, defineProviderBehavior } from "../provider/value-builders.js";
import { defineProviderAdapter } from "../provider/adapter-builder.js";
import type { BindingValueRef, ProviderAdapter } from "../provider/protocol.types.js";

const database = defineProviderCapability("database");
const integration = defineIntegrationReference("sqlite");
const connectionContract = defineConnectionContract({ path: { authoredValue: "fallback" } });

/** Options of {@link sqlite}. */
export interface SqliteOptions {
  /** The database file. Without it, the entry `default` reads `DATABASE_PATH`, and another key
   * reads `<KEY>_DATABASE_PATH`, then `DATABASE_PATH`. */
  readonly path?: string | BindingValueRef<string, string, "string">;
}

/** The SQLite entry of `defineApp`. */
export type SqliteAdapter = ProviderAdapter<typeof database, "sqlite">;

/**
 * Declares a SQLite `database` entry for the database service.
 * @param options - The file path, when it is not read from `DATABASE_PATH`.
 * @returns The `database` entry.
 * @throws TypeError for an unknown option or an empty path.
 * @example
 * ```ts
 * import { defineApp, defineEnv } from "relkit/config";
 * import { sqlite } from "relkit/database";
 * export default defineApp({ env: defineEnv({}), database: { default: sqlite() } });
 * ```
 * @category Database
 * @since 0.13.0
 */
export function sqlite(options: SqliteOptions = {}): SqliteAdapter {
  if (options === null || typeof options !== "object" || Array.isArray(options))
    throw new TypeError("sqlite options must be an object");
  for (const key of Object.keys(options))
    if (key !== "path") throw new TypeError(`Unknown sqlite option ${key}`);
  const path = options.path;
  if (path !== undefined && !isBindingValueRef(path) && (typeof path !== "string" || path === ""))
    throw new TypeError("sqlite path must be a non-empty string or a named binding value");
  return defineProviderAdapter({
    integration,
    capability: database,
    adapterId: "sqlite",
    connectionContract,
    connection: path === undefined ? {} : { path },
    behavior: defineProviderBehavior({}),
    variables: { path: { name: "DATABASE_PATH", type: "string" } },
  }) as unknown as SqliteAdapter;
}
