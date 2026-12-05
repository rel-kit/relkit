/**
 * The types of `Entity.schema`: Standard Schema values of an entity's row, insert, update, key and
 * page payloads, with RelKit's `pick`, `omit`, `partial`, `extend` and, on `row`, `with`.
 * `schema.page` is also callable with any row schema.
 */
import type {
  Schema,
  InferInput,
  InferOutput,
  StandardSchemaV1,
} from "../schema/standard-schema.types.js";
import type { ObjectInput, ObjectOutput, Shape } from "../schema/builder-composites.types.js";
import type { Insert, PrimaryKeyNames, Row, Simplify, Update } from "./entity.types.js";
import type { Page, RelationNames, WithRelations } from "./repository.types.js";

/** A JSON request carries a datetime as an ISO 8601 string; the handler receives a `Date`. */
type JsonInput<T> = {
  [K in keyof T]: Date extends T[K] ? Exclude<T[K], Date> | Date | string : T[K];
};

/**
 * An object schema of an entity payload.
 * @typeParam In - What it accepts.
 * @typeParam Out - What it gives the handler.
 */
export interface EntityObjectSchema<In, Out> extends Schema<In, Out> {
  /** Keeps some fields. */
  pick<const K extends keyof Out & keyof In & string>(
    ...keys: K[]
  ): EntityObjectSchema<Simplify<Pick<In, K>>, Simplify<Pick<Out, K>>>;
  /** Leaves some fields out. */
  omit<const K extends keyof Out & keyof In & string>(
    ...keys: K[]
  ): EntityObjectSchema<Simplify<Omit<In, K>>, Simplify<Omit<Out, K>>>;
  /** Makes every field optional. */
  partial(): EntityObjectSchema<Partial<In>, Partial<Out>>;
  /** Adds fields of any Standard Schema library. */
  extend<const S extends Shape>(
    shape: S,
  ): EntityObjectSchema<
    Simplify<Omit<In, keyof S> & ObjectInput<S>>,
    Simplify<Omit<Out, keyof S> & ObjectOutput<S>>
  >;
}

/**
 * The row schema: what a query returns, and `with` for populated relations.
 * @typeParam E - The entity.
 */
export interface EntityRowSchema<E> extends EntityObjectSchema<Row<E>, Row<E>> {
  /** Adds populated relations, one level deep, as a query with `populate` returns them. */
  with<const K extends RelationNames<E>>(
    ...relations: K[]
  ): EntityObjectSchema<WithRelations<E, K>, WithRelations<E, K>>;
}

/**
 * The page schema: uncalled, a page of rows; called with a row schema, a page of that shape.
 * @typeParam E - The entity.
 */
export interface EntityPageSchema<E> extends Schema<Page<E>, Page<E>> {
  <S extends StandardSchemaV1>(row: S): Schema<Page<E, InferInput<S>>, Page<E, InferOutput<S>>>;
}

/**
 * The schemas of one entity.
 * @typeParam E - The entity.
 */
export interface EntitySchemas<E> {
  /** What a query returns. */
  readonly row: EntityRowSchema<E>;
  /** What `insert({ data })` takes. */
  readonly insert: EntityObjectSchema<JsonInput<Insert<E>>, Insert<E>>;
  /** What `update({ data })` takes: every field optional, without the primary key. */
  readonly update: EntityObjectSchema<JsonInput<Update<E>>, Update<E>>;
  /** The primary key alone. */
  readonly id: EntityObjectSchema<
    Simplify<Pick<Row<E>, PrimaryKeyNames<E> & keyof Row<E>>>,
    Simplify<Pick<Row<E>, PrimaryKeyNames<E> & keyof Row<E>>>
  >;
  /** What `findMany` returns with `page`; callable with another row schema. */
  readonly page: EntityPageSchema<E>;
}
