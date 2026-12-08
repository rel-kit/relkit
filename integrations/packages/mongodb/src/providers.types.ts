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
  /**
   * Read replicas of this entry, each a connection string or an environment binding such as
   * `binding.secret("MAIN_REPLICA_URL")`. A function with `databaseAccess: "read"` reads from one
   * when it has caught up with the caller's last write.
   * @experimental Labs: read replicas can change in any release.
   */
  readonly replicas?: readonly MongoUrlInput[];
  /**
   * How long a read function waits for a replica to replay the caller's last write before it reads
   * from the primary, in milliseconds: 0, the default, checks once; at most 5000.
   * @experimental Labs: read replicas can change in any release.
   */
  readonly replicaWaitMs?: number;
  /** The pool of the database service: at most `max` connections. */
  readonly pool?: { readonly max?: number };
}
