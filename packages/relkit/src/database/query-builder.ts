/**
 * The query builder: the reports the repositories cannot write, such as totals per group, read
 * through a class RelKit declares. It is read-only, runs on the invocation's session and
 * transaction, and applies the entity's enabled filters, and those of each joined entity, when
 * the query is built: a callback filter without params fails with `RELKIT_DB_FILTER_PARAMS`
 * before any statement. MikroORM's builder is made for each run in `query-builder-sql.ts`.
 */
import { querySourceOf, type QuerySource } from "./query-source.js";
import { databaseError } from "./database-errors.js";
import { entityRuntimeOf } from "./define-entity.js";
import type { EntityRuntime } from "./define-entity.types.js";
import { activeFilterWhere } from "./entity-filters.js";
import type { AnyEntity, Row } from "./entity.types.js";
import type { BelongsTo, HasMany } from "./fields.types.js";
import type { QueryRun } from "./query-builder-sql.js";
import type {
  Aggregate,
  Having,
  QueryJoin,
  QueryOrder,
  QueryPath,
  QueryState,
  RelationTarget,
  Selected,
  Selection,
  SqlEntity,
} from "./query-builder.types.js";
import { readFilter, type FilterRecord } from "./repository-keys.js";
import type { RelationNames, Where } from "./repository.types.js";

/** The entity a relation of a record points to, or undefined for a field or an unknown name. */
function relationOf(
  record: EntityRuntime,
  name: string,
): BelongsTo<object> | HasMany<object> | undefined {
  const entry = record.fields[name];
  return typeof entry === "function"
    ? (entry as () => BelongsTo<object> | HasMany<object>)()
    : undefined;
}

/** Whether a row of the record holds the name: a field or a `belongsTo`. */
function holds(record: EntityRuntime, name: string): boolean {
  const entry = record.fields[name];
  if (entry === undefined) return false;
  return typeof entry !== "function" || relationOf(record, name)?.relation === "belongsTo";
}

/**
 * A read-only query of one entity, built step by step: each method returns a new builder.
 * @typeParam E - The entity.
 * @typeParam Joined - The relations it joined.
 * @typeParam Left - The relations it left-joined, whose fields may be null.
 * @typeParam Result - The rows it returns: the entity's rows, or the shape of `select`.
 * @category Database
 * @since 0.14.0
 */
export class QueryBuilder<
  E,
  Joined extends string = never,
  Left extends string = never,
  Result = Row<E>,
> {
  readonly #run: QueryRun;
  readonly #source: QuerySource;
  readonly #state: QueryState;

  /** Built by `queryBuilder`; not called by an application. */
  constructor(run: object, source: object, state: object) {
    this.#run = run as QueryRun;
    this.#source = source as QuerySource;
    this.#state = state as QueryState;
  }

  #next<J extends string = Joined, L extends string = Left, R = Result>(
    patch: Partial<QueryState>,
  ): QueryBuilder<E, J, L, R> {
    return new QueryBuilder(this.#run, this.#source, { ...this.#state, ...patch });
  }

  #path(path: string): string {
    const dot = path.indexOf(".");
    const join = this.#state.joins.find((item) => item.relation === path.slice(0, dot));
    const record =
      dot < 0
        ? this.#run.record
        : join && entityRuntimeOf(relationOf(this.#run.record, join.relation)!.target);
    if (record === undefined || !holds(record, path.slice(dot + 1)))
      throw new TypeError(
        `queryBuilder(${this.#run.record.name}) cannot read "${path}": name a field of the entity or "relation.field" of a joined relation`,
      );
    return path;
  }

  /** Keeps the rows that match: the repositories' `where`; a second call adds with `and`. */
  where(where: Where<E>): QueryBuilder<E, Joined, Left, Result> {
    const condition = readFilter(where as FilterRecord, this.#run.record.name);
    return this.#next({ conditions: [...this.#state.conditions, condition] });
  }

  #join(relation: string, where: object | undefined, left: boolean): QueryJoin {
    const target = relationOf(this.#run.record, relation);
    if (target === undefined)
      throw new TypeError(
        `queryBuilder(${this.#run.record.name}) has no relation "${relation}" to join`,
      );
    if (this.#state.joins.some((join) => join.relation === relation))
      throw new TypeError(`queryBuilder(${this.#run.record.name}) joins "${relation}" once`);
    const record = entityRuntimeOf(target.target);
    const filters = activeFilterWhere(record, this.#source.filters);
    const own = where === undefined ? [] : [readFilter(where as FilterRecord, record.name)];
    return { relation, left, conditions: [...filters, ...own] };
  }

  /** Joins a relation the entity declares: only rows with a related row are kept. */
  join<R extends RelationNames<E>>(
    relation: R,
    where?: Where<RelationTarget<E, R>>,
  ): QueryBuilder<E, Joined | R, Left, Result> {
    return this.#next({ joins: [...this.#state.joins, this.#join(relation, where, false)] });
  }

  /** Joins a relation and keeps a row without a related row; the related fields are then null. */
  leftJoin<R extends RelationNames<E>>(
    relation: R,
    where?: Where<RelationTarget<E, R>>,
  ): QueryBuilder<E, Joined | R, Left | R, Result> {
    return this.#next({ joins: [...this.#state.joins, this.#join(relation, where, true)] });
  }

  /** Returns the named fields and aggregates in place of the entity's rows. */
  select<const S extends Selection<E, Joined>>(
    selection: S,
  ): QueryBuilder<E, Joined, Left, Selected<E, Left, S>> {
    const entries = Object.entries(selection as Readonly<Record<string, string | Aggregate>>);
    if (entries.length === 0) throw new TypeError("select needs at least one output name");
    for (const [, item] of entries)
      if (typeof item === "string") this.#path(item);
      else if (item.field !== undefined) this.#path(item.field);
    return this.#next({ selection: Object.fromEntries(entries) });
  }

  /** Groups the rows by one field or several, of the entity or of a joined relation. */
  groupBy(
    fields: QueryPath<E, Joined> | readonly QueryPath<E, Joined>[],
  ): QueryBuilder<E, Joined, Left, Result> {
    const list = (typeof fields === "string" ? [fields] : [...fields]).map((path) =>
      this.#path(path),
    );
    return this.#next({ groupBy: [...this.#state.groupBy, ...list] });
  }

  /** Keeps the groups whose selected values match. */
  having(conditions: Having<Result>): QueryBuilder<E, Joined, Left, Result> {
    for (const name of Object.keys(conditions))
      if (this.#state.selection?.[name] === undefined)
        throw new TypeError(`having names "${name}", which select does not return`);
    return this.#next({
      having: [...this.#state.having, conditions as Readonly<Record<string, unknown>>],
    });
  }

  /** Orders by fields, or by the output names of `select`. */
  orderBy(
    order: QueryOrder<E, Joined, Result> | readonly QueryOrder<E, Joined, Result>[],
  ): QueryBuilder<E, Joined, Left, Result> {
    const list = (Array.isArray(order) ? order : [order]) as Readonly<Record<string, string>>[];
    for (const entry of list)
      for (const [name, direction] of Object.entries(entry)) {
        if (this.#state.selection?.[name] === undefined) this.#path(name);
        if (direction !== "asc" && direction !== "desc")
          throw new TypeError(`orderBy "${name}" takes "asc" or "desc"`);
      }
    return this.#next({ orderBy: [...this.#state.orderBy, ...list] });
  }

  /** Returns at most this many rows. */
  limit(limit: number): QueryBuilder<E, Joined, Left, Result> {
    if (!Number.isInteger(limit) || limit < 1)
      throw new TypeError("limit takes a whole number of at least 1");
    return this.#next({ limit });
  }

  /** Skips this many rows. */
  offset(offset: number): QueryBuilder<E, Joined, Left, Result> {
    if (!Number.isInteger(offset) || offset < 0)
      throw new TypeError("offset takes a whole number of at least 0");
    return this.#next({ offset });
  }

  /** Runs the query. */
  all(): Promise<Result[]> {
    return this.#source.rows(this.#run, this.#state) as Promise<Result[]>;
  }

  /** Runs the query and returns its first row, or null. */
  async one(): Promise<Result | null> {
    const [row] = await this.#source.rows(this.#run, { ...this.#state, limit: 1 });
    return (row as Result | undefined) ?? null;
  }

  /** The number of rows `all` returns without `limit` and `offset`: of groups when grouped. */
  count(): Promise<number> {
    return this.#source.count(this.#run, this.#state);
  }
}

/**
 * Starts a read-only query of an entity on a database context: `context.database`, a named
 * database or the `tx` of a transaction. A type error for an entity of a `mongo()` entry.
 * @param database - The database context.
 * @param entity - An entity of the context's service.
 * @returns The builder.
 * @throws DatabaseError `RELKIT_DB_FILTER_PARAMS` when an enabled callback filter has no params.
 * @throws DatabaseError `RELKIT_DB_QUERY_DIALECT` on a `mongo()` entry.
 * @example
 * ```ts
 * import { defineEntity, queryBuilder, sum } from "relkit/database";
 *
 * const Order = defineEntity("Order", (t) => ({ id: t.id(), status: t.string(), total: t.integer() }));
 * // Inside a handler: revenue per status.
 * const revenue = (database: object) =>
 *   queryBuilder(database, Order).select({ status: "status", revenue: sum("total") }).groupBy("status").all();
 * console.assert(typeof revenue === "function");
 * ```
 * @category Database
 * @since 0.14.0
 */
export function queryBuilder<E extends AnyEntity>(
  database: object,
  entity: E & SqlEntity<E>,
): QueryBuilder<E> {
  const source = querySourceOf(database);
  const record = entityRuntimeOf(entity);
  const schema = source.schemas.get(record);
  if (schema === undefined)
    throw new TypeError(
      `queryBuilder: entity ${record.name} is not registered in this database service`,
    );
  if (source.session.dialect === "mongo")
    throw databaseError(
      "RELKIT_DB_QUERY_DIALECT",
      "queryBuilder builds SQL, and this service opens a mongo() entry",
      record.name,
    );
  const conditions = activeFilterWhere(record, source.filters);
  const state: QueryState = { conditions, joins: [], groupBy: [], having: [], orderBy: [] };
  return new QueryBuilder<E>({ session: source.session, record, schema }, source, state);
}
