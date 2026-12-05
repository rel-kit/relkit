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
  /** Composite indexes, each a list of field or relation names. */
  readonly indexes?: readonly (readonly (keyof Fields & string)[])[];
  /**
   * Receives the built-in repository and returns methods: a built-in name replaces that method
   * with the same signature, and any other name adds one.
   */
  readonly extend?: (
    repo: Repository<Entity<Name, Fields, Keys>>,
  ) => Methods & ExtendCheck<Entity<Name, Fields, Keys>>;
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
  /** The `extend` callback. */
  readonly extend?: ExtendCallback;
}
