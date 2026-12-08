/**
 * The options and result of `activateDatabaseService`. The runtime adapter supplies the SQLite
 * dialect and the server supplies driver loaders, so `relkit/database` itself imports no runtime
 * module and no driver package.
 */
import type { MikroORM } from "@mikro-orm/core";
import type { DatabaseConnection } from "./database-connection.js";
import type { Database } from "./define-database.types.js";
import type { DatabaseDialect, SessionPort } from "./session.types.js";
import type { DatabaseTelemetry, DatabaseTelemetryOptions } from "./database-telemetry.types.js";

/** A module that carries a MikroORM driver class. */
export interface DriverModule {
  /** The driver class, such as MikroORM's `PostgreSqlDriver`. */
  readonly driver: object;
  /**
   * Connection options in place of the entry's URL, such as an embedded Postgres's `dbName` and
   * `driverOptions` in `@relkit/testing`.
   */
  readonly options?: object;
  /**
   * The migrations of a service on this driver, for a driver whose migrations are not MikroORM's
   * SQL migrator: `@relkit/mongodb` supplies MongoDB's.
   */
  readonly migrations?: (
    activation: DatabaseActivation<object>,
    options: { readonly folder?: string; readonly list?: readonly object[] },
  ) => Promise<import("./migrations.types.js").Migrations>;
}

/** How to open a database service. */
export interface DatabaseActivationOptions {
  /** The resolved `database` entry. */
  readonly connection: DatabaseConnection;
  /** The Kysely SQLite dialect of the runtime, from `relkit/runtime/bun` or `relkit/runtime/node`. */
  readonly sqliteDialect?: (path: string) => object | Promise<object>;
  /** Loads the Postgres driver of `@relkit/postgres`. */
  readonly postgresDriver?: () => Promise<DriverModule>;
  /** Loads the MySQL driver of `@relkit/mysql`. */
  readonly mysqlDriver?: () => Promise<DriverModule>;
  /** Loads the MongoDB driver of `@relkit/mongodb`. */
  readonly mongoDriver?: () => Promise<DriverModule>;
  /** `telemetry.database`, the Effect instrumentation and the record writer of the runtime. */
  readonly telemetry?: DatabaseTelemetryOptions;
  /**
   * True when the server runs in production without `RELKIT_CAUSAL_SECRET`: an entry with replicas
   * then fails to open with `RELKIT_DB_CAUSAL_SECRET` (Labs).
   */
  readonly requireCausalSecret?: boolean;
}

/**
 * An open database service.
 * @typeParam S - The service.
 */
export interface DatabaseActivation<S> {
  /** The dialect of its entry. */
  readonly dialect: DatabaseDialect;
  /** The key of the `database` entry it opened from. */
  readonly entry: string;
  /** The database context outside an invocation: each write commits on its own. */
  readonly context: Database<S>;
  /** Binds the repositories to another session, such as an invocation's. */
  readonly bind: (session: SessionPort) => Database<S>;
  /** MikroORM's instance; internal to RelKit and `relkit/database/advanced`. */
  readonly orm: MikroORM;
  /** The service's telemetry, for the invocation sessions' transaction spans. */
  readonly telemetry?: DatabaseTelemetry;
  /** Creates every table of the entities, for tests on an empty database. */
  readonly createSchema: () => Promise<void>;
  /** The run-time records of the service's entities. */
  readonly entities: readonly import("./define-entity.types.js").EntityRuntime[];
  /** The entry's read replicas, each opened as its own MikroORM instance (Labs). */
  readonly replicaSet?: import("./replica-session.js").ReplicaSet;
  /** The driver module the service opened with, for its own migrations. */
  readonly driverModule?: DriverModule;
  /** Closes the connection once; later calls share the first. */
  readonly close: () => Promise<void>;
}
