/**
 * Binds a database service's repositories to a session, and the two sessions every activation
 * has without an invocation: the automatic session, where each write commits on its own, and the
 * session of an explicit `transaction`, whose writes share one transaction and whose nested
 * `transaction` runs in a savepoint. The invocation session of `invocation-session.ts` implements
 * the same port.
 */
import type { EntitySchema } from "@mikro-orm/core";
import type { MikroORM } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import type { DatabaseServiceRuntime } from "./define-database.js";
import type { EntityRuntime } from "./define-entity.types.js";
import { entityRuntimeOf } from "./define-entity.js";
import { bindRepository } from "./repository.js";
import type { DatabaseDialect, SessionPort } from "./session.types.js";
import { isStatement, type SqlStatement } from "./sql.js";
import { observeDatabaseCall } from "./database-telemetry.js";
import type { DatabaseTelemetry } from "./database-telemetry.types.js";
import { databaseError } from "./database-errors.js";
import { withCodedFailure } from "./database-failure.js";
import { autoMongoSession } from "./mongo-session.js";
import type { FilterSettings } from "./entity-filters.types.js";

const SESSION = Symbol.for("relkit.database.session");
const QUERY = Symbol.for("relkit.database.query");

/** What the query builder reads from a database context. */
export interface QuerySource {
  readonly session: SessionPort;
  readonly schemas: ReadonlyMap<EntityRuntime, EntitySchema>;
  /** The filter params of `database.withFilters`. */
  readonly filters?: FilterSettings;
}

/**
 * The session, schemas and filter params of a database context, for the query builder.
 * @param database - A database context.
 * @returns Its query source.
 * @throws TypeError for a value that is not a database context.
 */
export function querySourceOf(database: object): QuerySource {
  const source = (database as Record<PropertyKey, QuerySource | undefined>)[QUERY];
  if (source === undefined) throw new TypeError("Expected a database context");
  return source;
}

/**
 * The session a database context is bound to.
 * @param database - A database context.
 * @returns Its session.
 * @throws TypeError for a value that is not a database context.
 */
export function sessionOf(database: object): SessionPort {
  const session = (database as Record<PropertyKey, SessionPort | undefined>)[SESSION];
  if (session === undefined) throw new TypeError("Expected a database context");
  return session;
}

/** What binding needs from an activation. */
export interface DatabaseState {
  /** The service's record. */
  readonly declaration: DatabaseServiceRuntime;
  /** The MikroORM schema of each entity. */
  readonly schemas: ReadonlyMap<EntityRuntime, EntitySchema>;
  /** The dialect of the entry. */
  readonly dialect: DatabaseDialect;
  /** The service's telemetry; repositories, `query` and `transaction` record spans with it. */
  readonly telemetry?: DatabaseTelemetry;
  /** The audit trail's schema, when an entity has `audit: true` (Labs). */
  readonly auditSchema?: EntitySchema;
}

/**
 * The database context on a session: one repository per entity and `transaction`.
 * @param state - The activation's record and schemas.
 * @param session - The session the repositories run on.
 * @param filters - The filter params of `database.withFilters` (Labs).
 * @returns The frozen context.
 */
export function bindDatabase(
  state: DatabaseState,
  session: SessionPort,
  filters?: FilterSettings,
): object {
  const repositories: Record<string, object> = {};
  for (const [name, entity] of Object.entries(state.declaration.entities)) {
    const record = entityRuntimeOf(entity);
    const schema = state.schemas.get(record)!;
    repositories[name] = bindRepository(
      {
        record,
        schema,
        session,
        ...(filters === undefined ? {} : { filters }),
        ...(record.audit === true && state.auditSchema !== undefined
          ? { audit: state.auditSchema }
          : {}),
      },
      state.declaration.extend[name],
      state.telemetry,
    );
  }
  const observe = <Value>(method: string, run: () => Promise<Value>, rows?: boolean) =>
    state.telemetry === undefined
      ? run()
      : observeDatabaseCall(state.telemetry, { method, builtIn: true }, run, (value) =>
          rows === true && Array.isArray(value) ? { rows: value.length } : {},
        );
  const database = {
    ...repositories,
    transaction: <Value>(run: (tx: object) => Promise<Value> | Value) =>
      observe("transaction", () =>
        // The callback is application code: only a driver failure, as at the commit, is recoded.
        withCodedFailure(
          "database.transaction",
          () => session.transaction(async (inner) => run(bindDatabase(state, inner, filters))),
          { driverOnly: true },
        ),
      ),
    // The same session with filter params on every repository call (Labs).
    withFilters: (params: FilterSettings) => {
      if (typeof params !== "object" || params === null)
        throw new TypeError("database.withFilters takes filter params by name");
      return bindDatabase(state, session, { ...filters, ...params });
    },
    query: async (statement: SqlStatement) => {
      if (!isStatement(statement))
        throw new TypeError("database.query takes a statement built with sql`…`");
      if (session.dialect === "mongo")
        throw databaseError(
          "RELKIT_DB_QUERY_DIALECT",
          "database.query runs SQL, and this service opens a mongo() entry",
        );
      return observe(
        "query",
        async () => {
          const rows = await withCodedFailure("database.query", () =>
            session.write((em) =>
              em.execute(
                statement.text,
                [...statement.parameters],
                "all",
                em.getTransactionContext(),
              ),
            ),
          );
          // The statement went around the session, so later reads must not see stale loaded rows.
          session.clear();
          // A driver may return rows without a prototype (`node:sqlite`): a row is a plain object.
          return Array.isArray(rows)
            ? rows.map((row: object) =>
                Object.getPrototypeOf(row) === Object.prototype ? row : { ...row },
              )
            : rows;
        },
        true,
      );
    },
  };
  Object.defineProperty(database, SESSION, { value: session });
  const source: QuerySource = {
    session,
    schemas: state.schemas,
    ...(filters === undefined ? {} : { filters }),
  };
  Object.defineProperty(database, QUERY, { value: source });
  return Object.freeze(database);
}

/**
 * The session outside an invocation: each read and write gets a fresh fork, so each write commits
 * on its own and no loaded row is shared.
 * @param orm - The activation's MikroORM instance.
 * @param dialect - The entry's dialect.
 * @returns The session.
 */
export function autoSession(orm: MikroORM, dialect: DatabaseDialect): SessionPort {
  if (dialect === "mongo") return autoMongoSession(orm);
  const fork = () => orm.em.fork() as SqlEntityManager;
  const session: SessionPort = {
    dialect,
    read: (run) => run(fork()),
    write: (run) => run(fork()),
    clear: () => {},
    entityManager: fork,
    transaction: (run) =>
      fork().transactional((em) => run(transactionSession(em as SqlEntityManager, dialect))),
  };
  return Object.freeze(session);
}

/**
 * The session of an open transaction: reads and writes share its entity manager, and a nested
 * `transaction` runs in a savepoint.
 * @param em - The transaction's entity manager.
 * @param dialect - The entry's dialect.
 * @returns The session.
 */
export function transactionSession(em: SqlEntityManager, dialect: DatabaseDialect): SessionPort {
  const session: SessionPort = {
    dialect,
    read: (run) => run(em),
    write: (run) => run(em),
    clear: () => em.clear(),
    entityManager: () => em,
    transaction: (run) =>
      em.transactional((inner) => run(transactionSession(inner as SqlEntityManager, dialect))),
  };
  return Object.freeze(session);
}
