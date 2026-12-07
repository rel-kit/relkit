/**
 * The options of `defineEntity` and the run-time record it stores on each entity. The record is
 * what the database service reads when it builds MikroORM metadata and binds repositories.
 */
import type { Entity } from "./entity.types.js";
import type { FieldMap } from "./fields.types.js";
import type { ExtendCheck, ExtendMethods, Repository, Where } from "./repository.types.js";

/**
 * The third argument of `defineEntity`.
 * @typeParam Name - The entity name.
 * @typeParam Fields - The field map.
 * @typeParam Keys - The composite unique keys.
 * @typeParam Methods - The methods `extend` returns.
 */
export interface EntityOptions<
  Name extends string,
  Fields extends FieldMap,
  Keys extends readonly (readonly (keyof Fields & string)[])[],
  Methods,
> {
  /** The table name; defaults to the snake-case plural of the entity name. */
  readonly table?: string;
  /**
   * `"preserve"` keeps each field name as its column name, for a table that already exists;
   * `"snake_case"`, the default, writes `createdAt` as `created_at`.
   */
  readonly columns?: "preserve" | "snake_case";
  /** Composite unique keys, each a list of field or relation names. */
  readonly uniques?: Keys;
  /**
   * Composite indexes, each a list of field or relation names, and vector indexes of `t.vector`
   * fields: `{ on: "embedding", type: "vector", distance: "cosine" }`.
   */
  readonly indexes?: readonly (
    readonly (keyof Fields & string)[] | VectorIndex<keyof Fields & string>
  )[];
  /**
   * Named filters that decide which rows every query of this entity, and every relation load of it,
   * can see. A filter on by `default` applies until a call turns it off; a `where` callback takes
   * the params that `database.withFilters` or a read's `filters` supplies, and a call without them
   * fails with `RELKIT_DB_FILTER_PARAMS` instead of reading every row.
   * @experimental Labs: filters can change in any release.
   */
  readonly filters?: Readonly<Record<string, EntityFilter<Entity<Name, Fields, Keys>>>>;
  /**
   * Lifecycle hooks of the key writes `insert`, `update`, `upsert` and `delete`. Each runs in the
   * write's savepoint: a hook that throws fails the write, which then writes nothing. Bulk methods
   * and `database.query` run no hook. Each run is counted per entity and hook name.
   * @experimental Labs: entity hooks can change in any release.
   */
  readonly hooks?: EntityHooks;
  /**
   * Records each key write in the service's audit trail: who made it, from `context.auth`, the
   * entity, the action and the names of the fields it set, never their values. Bulk methods and
   * `database.query` write no audit record.
   * @experimental Labs: the audit trail can change in any release.
   */
  readonly audit?: boolean;
  /**
   * Receives the built-in repository and returns methods: a built-in name replaces that method
   * with the same signature, and any other name adds one.
   */
  readonly extend?: (
    repo: Repository<Entity<Name, Fields, Keys>>,
  ) => Methods & ExtendCheck<Entity<Name, Fields, Keys>>;
}

/**
 * A vector index of a `t.vector` field, searched by `findNearest`: an HNSW index on Postgres.
 * @typeParam Field - The field names of the entity.
 */
export interface VectorIndex<Field extends string = string> {
  /** The `t.vector` field. */
  readonly on: Field;
  readonly type: "vector";
  /** The distance `findNearest` orders by: cosine, Euclidean (`l2`) or negative inner product. */
  readonly distance: "cosine" | "l2" | "inner";
  /** Fields a search filters on. MongoDB requires them in its search index; Postgres filters any field. */
  readonly filterBy?: readonly Field[];
}

/**
 * One named filter of an entity: a fixed `where`, or a callback that builds it from params, such as
 * the organization of a tenant filter.
 * @typeParam E - The entity.
 * @experimental Labs: filters can change in any release.
 */
export interface EntityFilter<E> {
  /** The rows the filter keeps. */
  readonly where: Where<E> | ((params: never) => Where<E>);
  /** Whether the filter is on until a call turns it off; false by default. */
  readonly default?: boolean;
}

/** A filter as the run time reads it. */
export interface EntityFilterRuntime {
  readonly where: object | ((params: object) => object);
  readonly default: boolean;
}

/**
 * The filters one call turns on, off, or gives params: `false` turns a filter off, `true` turns it
 * on, and an object turns it on with those params.
 * @experimental Labs: filters can change in any release.
 */
export type FilterParams = Readonly<Record<string, boolean | object>>;

/**
 * How a view is stored: `"virtual"` runs its query as a subquery on each read, `"view"` is a database
 * view and `"materialized"` a Postgres materialized view.
 * @experimental Labs: views can change in any release.
 */
export type ViewKind = "virtual" | "view" | "materialized";

/** A view as the run time reads it. */
export interface ViewRuntime {
  readonly kind: ViewKind;
  /** The query's SQL text. */
  readonly expression: string;
  /** The names of the entities its query reads, for the graph. */
  readonly reads: readonly string[];
}

/** A row or the data of a write, as a hook receives it. */
type HookRecord = Readonly<Record<string, unknown>>;

/**
 * The lifecycle hooks of an entity's key writes. A `before` hook receives what the call passed and an
 * `after` hook the row it wrote, or `null` when no row matched.
 * @experimental Labs: entity hooks can change in any release.
 */
export interface EntityHooks {
  readonly beforeInsert?: (args: { readonly data: HookRecord }) => void | Promise<void>;
  readonly afterInsert?: (args: { readonly row: HookRecord }) => void | Promise<void>;
  readonly beforeUpdate?: (args: {
    readonly where: HookRecord;
    readonly data: HookRecord;
  }) => void | Promise<void>;
  readonly afterUpdate?: (args: { readonly row: HookRecord | null }) => void | Promise<void>;
  readonly beforeUpsert?: (args: {
    readonly where: HookRecord;
    readonly create: HookRecord;
    readonly update: HookRecord;
  }) => void | Promise<void>;
  readonly afterUpsert?: (args: { readonly row: HookRecord }) => void | Promise<void>;
  readonly beforeDelete?: (args: { readonly where: HookRecord }) => void | Promise<void>;
  readonly afterDelete?: (args: { readonly row: HookRecord | null }) => void | Promise<void>;
}

/** An `extend` callback as the run time calls it. */
export type ExtendCallback = (repo: object) => ExtendMethods<never>;

/** The run-time record of an entity. */
export interface EntityRuntime {
  /** The entity name. */
  readonly name: string;
  /** The field map, with relations still behind `() =>`. */
  readonly fields: FieldMap;
  /** The table name. */
  readonly table: string;
  /** How field names become column names. */
  readonly columns: "preserve" | "snake_case";
  /** Composite unique keys. */
  readonly uniques: readonly (readonly string[])[];
  /** Composite indexes. */
  readonly indexes: readonly (readonly string[])[];
  /** Vector indexes. */
  readonly vectorIndexes: readonly VectorIndex[];
  /** The view behind a `defineView` entity (Labs). */
  readonly view?: ViewRuntime;
  /** The named filters. */
  readonly filters: Readonly<Record<string, EntityFilterRuntime>>;
  /** The lifecycle hooks (Labs). */
  readonly hooks?: EntityHooks;
  /** Whether key writes are recorded in the audit trail (Labs). */
  readonly audit?: boolean;
  /** The `extend` callback. */
  readonly extend?: ExtendCallback;
}
