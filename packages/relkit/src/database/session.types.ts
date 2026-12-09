/**
 * The port between repositories and the session they run on. The database service gives each
 * invocation one session; a repository asks it for the current entity manager and runs every write
 * through `write`, which is where the session opens its transaction and savepoint. On MongoDB the
 * entity manager is MikroORM's `MongoEntityManager`, typed here as the SQL one: repositories call
 * only the methods both share there, and the MongoDB paths that need more cast it back.
 */
import type { SqlEntityManager } from "@mikro-orm/sql";

/** The databases RelKit opens through MikroORM: three SQL databases and MongoDB. */
export type DatabaseDialect = "sqlite" | "postgres" | "mysql" | "mongo";

/** What a repository needs from its session. */
export interface SessionPort {
  /** The dialect of the session's connection. */
  readonly dialect: DatabaseDialect;
  /**
   * Runs a read on the session's current entity manager.
   * @param run - The read.
   * @returns Its result.
   */
  read<Value>(run: (em: SqlEntityManager) => Promise<Value>): Promise<Value>;
  /**
   * Runs one repository write: in the session's transaction and its own savepoint when the
   * session has one, or on its own otherwise.
   * @param run - The write.
   * @returns Its result.
   */
  write<Value>(run: (em: SqlEntityManager) => Promise<Value>): Promise<Value>;
  /** Forgets the rows the session has loaded, after a write that bypassed it. */
  clear(): void;
  /** MikroORM's entity manager of the session; internal to RelKit, never handed to an application. */
  entityManager(): SqlEntityManager;
  /**
   * Runs the callback in a transaction, or in a savepoint inside the session's transaction.
   * @param run - Receives the session of the transaction.
   * @returns The callback's result, after the commit.
   */
  transaction<Value>(run: (session: SessionPort) => Promise<Value>): Promise<Value>;
  /** The signed-in user's id for the audit trail, from `context.auth` (Labs). */
  readonly actor?: () => Promise<string | null>;
}

/** What one repository is bound to. */
export interface RepositoryBinding {
  /** The entity's run-time record. */
  readonly record: import("./define-entity.types.js").EntityRuntime;
  /** The entity's MikroORM schema. */
  readonly schema: import("@mikro-orm/core").EntitySchema;
  /** The session the repository runs on. */
  readonly session: SessionPort;
  /** The audit trail's schema, for an entity with `audit: true` (Labs). */
  readonly audit?: import("@mikro-orm/core").EntitySchema;
  /** The filter params of `database.withFilters`, for every call of the repository (Labs). */
  readonly filters?: import("./entity-filters.types.js").FilterSettings;
}
