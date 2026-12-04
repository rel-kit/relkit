import type { ConnectionName } from "relkit/contracts";
import type { ApplicationEnv, DrizzleModelMap, DrizzleOverrides, TablesOf } from "./types.js";

/**
 * Lazy authoring options preserving native client and model extension inference.
 * @typeParam Client - Acquired native client type.
 * @typeParam Schema - Authored schema containing supported Drizzle tables.
 * @typeParam Models - Table-specific authored extensions.
 */
export interface DefineDrizzleServiceOptions<
  Client,
  Schema extends Readonly<Record<string, unknown>>,
  Models extends DrizzleModelMap<TablesOf<Schema>>,
> {
  readonly id?: string;
  /**
   * Makes this service `ctx.database` and the Better Auth database when an application defines
   * several Drizzle services. A single service is the default without it.
   */
  readonly default?: boolean;
  readonly schema: Schema;
  /**
   * The `database` entry the service opens from: the entry `default`, or the only one, when
   * omitted. Ignored when `client` is given.
   */
  readonly connection?: ConnectionName<"database">;
  /**
   * Acquires a native client when the owner Layer is first built. When omitted, RelKit opens the
   * client from the service's `database` entry and closes it at shutdown.
   * @param context - First activation environment.
   * @returns Native client or acquisition Promise; failures retain native identity.
   */
  readonly client?: (context: { readonly env: ApplicationEnv }) => Client | Promise<Client>;
  readonly models?: Models;
  readonly overrides?: DrizzleOverrides<TablesOf<Schema>>;
  /**
   * Releases the owned native client once admitted work has drained.
   * @param database - Successfully acquired client.
   * @returns Optional native completion; failure remains visible at close.
   */
  readonly dispose?: (database: Client) => unknown | Promise<unknown>;
}
