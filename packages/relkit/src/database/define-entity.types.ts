/**
 * The options of `defineEntity` and the run-time record it stores on each entity. The record is
 * what the database service reads when it builds MikroORM metadata and binds repositories.
 */
import type { Entity } from "./entity.types.js";
import type { FieldMap } from "./fields.types.js";
import type { ExtendCheck, ExtendMethods, Repository } from "./repository.types.js";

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
  /** The `extend` callback. */
  readonly extend?: ExtendCallback;
}
