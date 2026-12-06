/** Authoring contracts for the MongoDB `database` entry of `defineApp`. */
import type { BindingValueRef } from "relkit/provider";

/** A connection string given inline or as an environment binding. */
export type MongoUrlInput =
  | string
  | BindingValueRef<string, string, "string">
  | BindingValueRef<string, string, "secret-string">;

/** Options for `mongo()`. */
export interface MongoOptions {
  /** MongoDB connection string (`mongodb:` or `mongodb+srv:`, with the database name in its path). Without it, the entry `default` reads `MONGO_URL`, and another key
   * reads `<KEY>_MONGO_URL`, then `MONGO_URL`. It never reads `DATABASE_URL`. */
  readonly url?: MongoUrlInput;
  /** The pool of the database service: at most `max` connections. */
  readonly pool?: { readonly max?: number };
}
