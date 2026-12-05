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

/** What binding needs from an activation. */
export interface DatabaseState {
  /** The service's record. */
  readonly declaration: DatabaseServiceRuntime;
  /** The MikroORM schema of each entity. */
  readonly schemas: ReadonlyMap<EntityRuntime, EntitySchema>;
  /** The dialect of the entry. */
  readonly dialect: DatabaseDialect;
}

/**
 * The database context on a session: one repository per entity and `transaction`.
 * @param state - The activation's record and schemas.
 * @param session - The session the repositories run on.
 * @returns The frozen context.
 */
export function bindDatabase(state: DatabaseState, session: SessionPort): object {
  const repositories: Record<string, object> = {};
  for (const [name, entity] of Object.entries(state.declaration.entities)) {
    const record = entityRuntimeOf(entity);
    const schema = state.schemas.get(record)!;
    repositories[name] = bindRepository({ record, schema, session }, state.declaration.extend[name]);
  }
  return Object.freeze({
    ...repositories,
    transaction: <Value>(run: (tx: object) => Promise<Value> | Value) =>
      session.transaction(async (inner) => run(bindDatabase(state, inner))),
  });
}

/**
 * The session outside an invocation: each read and write gets a fresh fork, so each write commits
 * on its own and no loaded row is shared.
 * @param orm - The activation's MikroORM instance.
 * @param dialect - The entry's dialect.
 * @returns The session.
 */
export function autoSession(orm: MikroORM, dialect: DatabaseDialect): SessionPort {
  const fork = () => orm.em.fork() as SqlEntityManager;
  const session: SessionPort = {
    dialect,
    read: (run) => run(fork()),
    write: (run) => run(fork()),
    clear: () => {},
    transaction: (run) => fork().transactional((em) => run(transactionSession(em as SqlEntityManager, dialect))),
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
    transaction: (run) => em.transactional((inner) => run(transactionSession(inner as SqlEntityManager, dialect))),
  };
  return Object.freeze(session);
}
