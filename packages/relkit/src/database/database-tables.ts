/**
 * Access to a database context's tables by table name, for RelKit's own adapters that address
 * rows by table, such as the Better Auth adapter of `@relkit/better-auth`. Reads and writes run on
 * the context's session, so inside an invocation they join its transaction (a write in its own
 * savepoint) and outside one each write commits on its own. Filters are MikroORM's.
 */
import { codedTypeError } from "../diagnostics/failure/index.js";
import { wrap, type EntityMetadata } from "@mikro-orm/core";
import { DatabaseSchema, type SqlEntityManager } from "@mikro-orm/sql";
import { sessionOf } from "./database-context.js";

/** A plain row, with relations as their keys. */
type Row = Record<string, unknown>;

/** One table's columns, as a schema check reads them. */
export interface TableShape {
  /** The table name. */
  readonly name: string;
  /** Each column: its name, whether it accepts `null`, and whether it has a database default. */
  readonly columns: readonly {
    readonly name: string;
    readonly nullable: boolean;
    readonly hasDefault: boolean;
  }[];
}

/** The tables of one database context. */
export interface DatabaseTables {
  /** Inserts one row and returns it as stored. */
  readonly create: (table: string, data: Row) => Promise<Row>;
  /** The first row the filter matches, or null. */
  readonly findOne: (table: string, where: object) => Promise<Row | null>;
  /** The rows the filter matches. */
  readonly findMany: (
    table: string,
    where: object,
    options?: {
      readonly limit?: number;
      readonly offset?: number;
      readonly orderBy?: Readonly<Record<string, "asc" | "desc">>;
    },
  ) => Promise<Row[]>;
  /** How many rows the filter matches. */
  readonly count: (table: string, where: object) => Promise<number>;
  /** Changes the first row the filter matches; returns it, or null when none matched. */
  readonly update: (table: string, where: object, set: Row) => Promise<Row | null>;
  /** Changes every row the filter matches; returns how many. */
  readonly updateMany: (table: string, where: object, set: Row) => Promise<number>;
  /** Deletes every row the filter matches; returns how many. */
  readonly deleteMany: (table: string, where: object) => Promise<number>;
  /** Every table and its columns as the database holds them now. */
  readonly shapes: () => Promise<TableShape[]>;
}

/**
 * The entity metadata of a table.
 * @param em - An entity manager.
 * @param table - The table name.
 * @returns Its metadata.
 * @throws TypeError when no entity of the service maps the table.
 */
function metadataOf(em: SqlEntityManager, table: string): EntityMetadata {
  const all: unknown = em.getMetadata().getAll();
  // A map in MikroORM 7, a dictionary before it.
  const metas = (
    all instanceof Map ? [...all.values()] : Object.values(all as object)
  ) as EntityMetadata[];
  const found = metas.find((meta) => meta.tableName === table);
  if (found === undefined)
    throw new TypeError(`No entity of this database service maps the table "${table}"`);
  return found;
}

/** A plain row of a loaded entity. */
const plain = (entity: object | null): Row | null =>
  entity === null ? null : (wrap(entity).toObject() as Row);

const mongoAuthError = () =>
  codedTypeError({
    code: "RELKIT_AUTH_CONFIG",
    message: "Better Auth needs a SQL database, and its database service opens a mongo() entry.",
    fix: {
      text: "Give auth a sqlite(), postgres() or mysql() entry and keep MongoDB on another service.",
    },
  });

/**
 * The tables of a database context.
 * @param database - `context.database`, an activation's context or a `tx` of `transaction`.
 * @returns Table access on the context's session.
 * @throws TypeError for a value that is not a database context, or one of a `mongo()` entry: Better
 * Auth, its only user, needs a SQL database.
 */
export function databaseTables(database: object): DatabaseTables {
  const session = sessionOf(database);
  if (session.dialect === "mongo") throw mongoAuthError();
  const read = { disableIdentityMap: true } as const;
  const tables: DatabaseTables = {
    create: (table, data) =>
      session.write(async (em) => {
        const meta = metadataOf(em, table);
        const entity = em.create(meta.class, data as never);
        await em.persist(entity).flush();
        const key = Object.fromEntries(
          meta.primaryKeys.map((name) => [name, Reflect.get(entity, name)]),
        );
        return plain(await em.findOne(meta.class, key as never, read))!;
      }),
    findOne: (table, where) =>
      session.read(async (em) =>
        plain(await em.findOne(metadataOf(em, table).class, where as never, read)),
      ),
    findMany: (table, where, options = {}) =>
      session.read(async (em) =>
        (
          await em.find(metadataOf(em, table).class, where as never, {
            ...read,
            ...(options.limit === undefined ? {} : { limit: options.limit }),
            ...(options.offset === undefined ? {} : { offset: options.offset }),
            ...(options.orderBy === undefined ? {} : { orderBy: options.orderBy as never }),
          })
        ).map((entity) => plain(entity)!),
      ),
    count: (table, where) =>
      session.read((em) => em.count(metadataOf(em, table).class, where as never)),
    update: (table, where, set) =>
      session.write(async (em) => {
        const meta = metadataOf(em, table);
        const entity = await em.findOne(meta.class, where as never, read);
        if (entity === null) return null;
        const key = Object.fromEntries(
          meta.primaryKeys.map((name) => [name, Reflect.get(entity, name)]),
        );
        await em.nativeUpdate(meta.class, key as never, set as never);
        return plain(await em.findOne(meta.class, key as never, read));
      }),
    updateMany: (table, where, set) =>
      session.write((em) =>
        em.nativeUpdate(metadataOf(em, table).class, where as never, set as never),
      ),
    deleteMany: (table, where) =>
      session.write((em) => em.nativeDelete(metadataOf(em, table).class, where as never)),
    shapes: () =>
      session.read(async (em) => {
        const schema = await DatabaseSchema.create(
          em.getConnection(),
          em.getPlatform(),
          em.config as never,
        );
        return schema.getTables().map((table) => ({
          name: table.name,
          columns: table.getColumns().map((column) => ({
            name: column.name,
            nullable: column.nullable === true,
            hasDefault: column.default != null,
          })),
        }));
      }),
  };
  return Object.freeze(tables);
}
