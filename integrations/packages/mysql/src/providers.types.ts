/** Authoring contracts for the MySQL `database` entry of `defineApp`. */
import type { BindingValueRef } from "relkit/provider";

/** A connection string given inline or as an environment binding. */
export type MysqlUrlInput =
  | string
  | BindingValueRef<string, string, "string">
  | BindingValueRef<string, string, "secret-string">;

/** Options for `mysql()`. */
export interface MysqlOptions {
  /** MySQL connection string. Without it, the entry `default` reads `MYSQL_URL`, and another key
   * reads `<KEY>_MYSQL_URL`, then `MYSQL_URL`. It never reads `DATABASE_URL`. */
  readonly url?: MysqlUrlInput;
  /** The pool of the database service: at most `max` connections. */
  readonly pool?: { readonly max?: number };
}
