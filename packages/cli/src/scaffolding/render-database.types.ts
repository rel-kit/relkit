/**
 * Carries the selected native database dialect and physical source destinations
 * between database/auth scaffold stages. Values describe source declarations;
 * no connection, transaction or provider ownership is acquired by planning.
 */

import type { DatabaseDialect } from "create-relkit/add-types";

/** Validated discovered/planned native database and registered schema locations. */
export interface RenderedDatabase {
  readonly dialect: DatabaseDialect;
  readonly servicePath: string;
  readonly schemaPath: string;
}

/** A request for the Drizzle database that `relkit add auth` creates when the app has none. */
export interface DrizzleDatabaseRequest {
  readonly dialect: DatabaseDialect;
  readonly authSchema?: boolean;
}
