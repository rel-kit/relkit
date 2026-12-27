/**
 * Opens a database service: loads MikroORM, builds the entities' metadata, connects with the
 * driver of the entry's function, and binds the repositories to a session. SQLite gets its Kysely
 * dialect from the runtime adapter and one connection per entry with `busy_timeout`; Postgres,
 * MySQL and MongoDB get their driver class from the RelKit package that carries it. A MongoDB
 * entry on a standalone server, which cannot run transactions, is refused. Each activation owns
 * one MikroORM instance and closes it once.
 */
import type { MikroORM, Options } from "@mikro-orm/core";
import type { DatabaseConnection } from "./database-connection.js";
import type { Database, DatabaseService } from "./define-database.types.js";
import { databaseRuntimeOf } from "./define-database.js";
import { entityRuntimeOf } from "./define-entity.js";
import { buildEntitySchemas } from "./entity-metadata.js";
import { bindDatabase, autoSession, type DatabaseState } from "./database-context.js";
import type { DatabaseDialect, SessionPort } from "./session.types.js";
import type {
  DatabaseActivation,
  DatabaseActivationOptions,
  DriverModule,
} from "./activate-database.types.js";
import { databaseTelemetry, observeDatabaseCall } from "./database-telemetry.js";
import { databaseLogger } from "./database-logger.js";
import { assertReplicaSet } from "./mongo-activation.js";
import { keepRawFragments } from "./raw-fragments.js";
import { openReplicas } from "./replica-activation.js";
import { auditEntity } from "./audit-entity.js";
import { assertCausalSecret } from "./causal-keys.js";
import { assertDialectCapabilities } from "./dialect-capabilities.js";
export type {
  DatabaseActivation,
  DatabaseActivationOptions,
  DriverModule,
} from "./activate-database.types.js";

/** How long a second process waits for SQLite's write lock, in milliseconds. */
const SQLITE_BUSY_TIMEOUT_MS = 5_000;

/**
 * Opens a database service from a resolved entry.
 * @typeParam S - The service.
 * @param service - The declaration from `defineDatabase`.
 * @param options - The entry and the driver sources of the runtime.
 * @returns The database context, the session factory and `close`.
 * @throws TypeError for an entry function the module cannot open, or a missing driver source.
 * @throws DatabaseError `RELKIT_DB_CAUSAL_SECRET` for replicas without a causal key in production.
 * @throws DatabaseError `RELKIT_DB_VIEW_DIALECT` or `RELKIT_DB_AUDIT_NAME` for an entity the entry's
 * database cannot hold.
 */
export async function activateDatabaseService<S extends DatabaseService<any, any>>(
  service: S,
  options: DatabaseActivationOptions,
): Promise<DatabaseActivation<S>> {
  const declaration = databaseRuntimeOf(service);
  const { connection } = options;
  // Before any connection: servers without a shared key drop each other's causal tokens.
  assertCausalSecret(
    connection.entry,
    connection.replicas?.length ?? 0,
    options.requireCausalSecret,
  );
  const core = await import("@mikro-orm/core");
  keepRawFragments();
  const { dialect, settings, module } = await driverSettings(options);
  assertVectorDialect(declaration.entities, dialect);
  assertDialectCapabilities(declaration.entities, dialect, connection.entry);
  const audited = Object.values(declaration.entities).some(
    (entity) => entityRuntimeOf(entity).audit === true,
  );
  const audit = audited ? auditEntity(dialect === "mongo") : undefined;
  const schemas = buildEntitySchemas(
    core.EntitySchema,
    [...Object.values(declaration.entities), ...(audit === undefined ? [] : [audit])],
    core.Type as never,
    dialect,
  );
  const telemetry = databaseTelemetry(options.connection.entry, dialect, options.telemetry);
  const orm = await observeDatabaseCall(
    telemetry,
    { method: "acquire", builtIn: true },
    async () => {
      const opened = await core.MikroORM.init({
        ...settings,
        entities: [...schemas.values()],
        allowGlobalContext: false,
        // RelKit's logger records statement text and never enables the query-params namespace.
        debug: false,
        loggerFactory: () => databaseLogger(telemetry),
      } as Options);
      if (dialect === "sqlite")
        await opened.em.getConnection().execute(`pragma busy_timeout = ${SQLITE_BUSY_TIMEOUT_MS}`);
      if (dialect === "mongo")
        await assertReplicaSet(opened, options.connection.entry).catch(async (error: unknown) => {
          await opened.close(true);
          throw error;
        });
      return opened;
    },
  );
  const auditSchema = audit === undefined ? undefined : schemas.get(entityRuntimeOf(audit));
  const state: DatabaseState = {
    declaration,
    schemas,
    dialect,
    telemetry,
    ...(auditSchema === undefined ? {} : { auditSchema }),
  };
  // The replicas share the primary's schemas, so a repository's schema names the same entity there.
  const replicaSet = await openReplicas(orm, dialect, options.connection, settings, schemas).catch(
    async (error: unknown) => {
      await orm.close(true);
      throw error;
    },
  );

  let closing: Promise<void> | undefined;
  return Object.freeze({
    dialect,
    entry: options.connection.entry,
    context: bindDatabase(state, autoSession(orm, dialect)) as Database<S>,
    bind: (session: SessionPort) => bindDatabase(state, session) as Database<S>,
    orm,
    telemetry,
    createSchema: () => orm.schema.create(),
    entities: [...schemas.keys()],
    ...(module === undefined ? {} : { driverModule: module }),
    ...(replicaSet === undefined ? {} : { replicaSet }),
    close: () =>
      (closing ??= observeDatabaseCall(telemetry, { method: "close", builtIn: true }, async () => {
        await Promise.all(
          (replicaSet?.replicas ?? []).map(({ orm: replica }) => replica.close(true)),
        );
        await orm.close(true);
      })),
  });
}

/**
 * Fails an entity with a vector field on a database other than Postgres.
 * @param entities - The service's entities.
 * @param dialect - The entry's dialect.
 * @throws TypeError naming the entity and the field.
 */
function assertVectorDialect(entities: Readonly<Record<string, object>>, dialect: DatabaseDialect) {
  if (dialect === "postgres" || dialect === "mongo") return;
  for (const entity of Object.values(entities)) {
    const record = entityRuntimeOf(entity);
    for (const [key, field] of Object.entries(record.fields))
      if ((field as { spec?: { kind?: string } }).spec?.kind === "vector")
        throw new TypeError(
          `Entity ${record.name} field "${key}" is a vector, which needs a postgres() or mongo() entry; this service opens ${dialect}`,
        );
  }
}

/**
 * The MikroORM driver settings of an entry.
 * @param options - The entry and driver sources.
 * @returns The dialect and the options for `MikroORM.init`.
 */
async function driverSettings(options: DatabaseActivationOptions): Promise<{
  readonly dialect: DatabaseDialect;
  readonly settings: Partial<Options>;
  readonly module?: DriverModule;
}> {
  const { connection } = options;
  if (connection.adapterId === "sqlite")
    return { dialect: "sqlite", settings: await sqliteSettings(connection, options) };
  const drivers = {
    postgres: ["postgres", "@relkit/postgres", options.postgresDriver],
    mysql: ["mysql", "@relkit/mysql", options.mysqlDriver],
    mongo: ["mongo", "@relkit/mongodb", options.mongoDriver],
  } as const;
  const known = drivers[connection.adapterId as keyof typeof drivers];
  if (known !== undefined) {
    const [dialect, name, source] = known;
    const driver = source === undefined ? undefined : await source();
    if (driver === undefined || (connection.url === undefined && driver.options === undefined))
      throw new TypeError(
        `database.${connection.entry} is ${connection.adapterId}(): install ${name} and set its URL`,
      );
    return {
      dialect,
      module: driver,
      settings: {
        driver: driver.driver,
        ...(driver.options ?? { clientUrl: connection.url }),
        ...(connection.poolMax === undefined ? {} : { pool: { max: connection.poolMax } }),
      } as Partial<Options>,
    };
  }
  throw new TypeError(
    `database.${connection.entry} is ${connection.adapterId}(), which the database service cannot open`,
  );
}

/**
 * The settings of a SQLite entry: `@mikro-orm/sql`'s `SqliteDriver` with the runtime's dialect.
 * @param connection - The entry.
 * @param options - The driver sources.
 * @returns The options for `MikroORM.init`.
 */
async function sqliteSettings(
  connection: DatabaseConnection,
  options: DatabaseActivationOptions,
): Promise<Partial<Options>> {
  if (connection.path === undefined)
    throw new TypeError(`database.${connection.entry} is sqlite() without a path`);
  if (options.sqliteDialect === undefined)
    throw new TypeError(
      "The SQLite database needs the runtime's dialect: pass sqliteDialect from relkit/runtime/bun or relkit/runtime/node",
    );
  const { SqliteDriver } = await import("@mikro-orm/sql");
  return {
    driver: SqliteDriver,
    dbName: connection.path,
    driverOptions: await options.sqliteDialect(connection.path),
  } as Partial<Options>;
}

/**
 * MikroORM's instance of an activation, for RelKit's own tooling; internal to RelKit.
 * @param activation - An activation.
 * @returns Its MikroORM instance.
 */
export function ormOf(activation: { readonly orm: MikroORM }): MikroORM {
  return activation.orm;
}
