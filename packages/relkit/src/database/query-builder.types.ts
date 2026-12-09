/**
 * The types of the query builder: the paths a query names, the rows `select` returns and the
 * conditions of `having`. A path is a field of the entity or `"relation.field"` of a joined
 * relation, so a query cannot name a relation it did not join.
 */
import type { FieldsOf, Row } from "./entity.types.js";
import type { BelongsTo, Field, HasMany } from "./fields.types.js";
import type { FieldOperators } from "./repository.types.js";

/** The aggregate functions of the query builder. */
export type AggregateKind = "count" | "sum" | "avg" | "min" | "max";

/**
 * An aggregate of `select`, built by `count`, `sum`, `avg`, `min` or `max`.
 * @typeParam Kind - The function.
 * @typeParam Path - The field it reads; none for `count()`.
 */
export interface Aggregate<
  Kind extends AggregateKind = AggregateKind,
  Path extends string | undefined = string | undefined,
> {
  readonly aggregate: Kind;
  readonly field: Path;
}

/** The entity a relation of `E` points to. */
export type RelationTarget<E, Relation> = Relation extends keyof FieldsOf<E>
  ? FieldsOf<E>[Relation] extends () => BelongsTo<infer Target, boolean> | HasMany<infer Target>
    ? Target
    : never
  : never;

/** The fields of the joined relations, as `"relation.field"`. */
type JoinedPath<E, Joined extends string> = {
  [Relation in Joined]: `${Relation}.${keyof Row<RelationTarget<E, Relation>> & string}`;
}[Joined];

/**
 * A field a query names: one of the entity, or `"relation.field"` of a joined relation.
 * @typeParam E - The entity.
 * @typeParam Joined - The relations the query joined.
 */
export type QueryPath<E, Joined extends string> = (keyof Row<E> & string) | JoinedPath<E, Joined>;

/** The value of a path; a field of a left-joined relation may be null. */
type PathValue<E, Left extends string, Path> = Path extends keyof Row<E>
  ? Row<E>[Path]
  : Path extends `${infer Relation}.${infer Name}`
    ? Name extends keyof Row<RelationTarget<E, Relation>>
      ? Row<RelationTarget<E, Relation>>[Name] | (Relation extends Left ? null : never)
      : never
    : never;

/** What one entry of `select` returns. */
type SelectedValue<E, Left extends string, Item> =
  Item extends Aggregate<infer Kind, infer Path>
    ? Kind extends "count"
      ? number
      : Kind extends "sum" | "avg"
        ? number | null
        : PathValue<E, Left, Path> | null
    : PathValue<E, Left, Item>;

/**
 * The argument of `select`: output names with the field or the aggregate each holds.
 * @typeParam E - The entity.
 * @typeParam Joined - The relations the query joined.
 */
export type Selection<E, Joined extends string> = Readonly<
  Record<
    string,
    | QueryPath<E, Joined>
    | Aggregate<"count", QueryPath<E, Joined> | undefined>
    | Aggregate<"sum" | "avg" | "min" | "max", QueryPath<E, Joined>>
  >
>;

/** The rows a `select` returns: its output names with the fields' types. */
export type Selected<E, Left extends string, S> = {
  -readonly [Name in keyof S]: SelectedValue<E, Left, S[Name]>;
} & {};

/** The comparison operators `having` takes. */
type HavingOperators<Value> = Pick<
  FieldOperators<Value>,
  "$eq" | "$ne" | "$gt" | "$gte" | "$lt" | "$lte" | "$in" | "$nin"
>;

/**
 * The argument of `having`: conditions on the output names of `select`.
 * @typeParam Result - The rows of the `select`.
 */
export type Having<Result> = {
  readonly [Name in keyof Result]?: Result[Name] | HavingOperators<NonNullable<Result[Name]>>;
};

/**
 * The argument of `orderBy`: fields of the entity, of a joined relation, or output names of
 * `select`.
 */
export type QueryOrder<E, Joined extends string, Result> = {
  readonly [Name in QueryPath<E, Joined> | (keyof Result & string)]?: "asc" | "desc";
};

/** Whether an entity has a MongoDB ObjectId key, which only an entity of a `mongo()` entry has. */
export type HasObjectId<E> = true extends {
  [Name in keyof FieldsOf<E>]: FieldsOf<E>[Name] extends Field<any, infer Flags>
    ? Flags extends { readonly objectId: true }
      ? true
      : false
    : false;
}[keyof FieldsOf<E>]
  ? true
  : false;

/**
 * An entity of a SQL database. For an entity of a `mongo()` entry it is a message, so
 * `queryBuilder` does not type-check there: MongoDB has no SQL query builder.
 */
export type SqlEntity<E> =
  HasObjectId<E> extends true
    ? "queryBuilder builds SQL: an entity of a mongo() entry has none. Use the repository methods."
    : unknown;

/** The steps of a query, as the run time records them. */
export interface QueryState {
  /** `where` conditions of the entity, its active filters first. */
  readonly conditions: readonly object[];
  readonly joins: readonly QueryJoin[];
  readonly selection?: Readonly<Record<string, string | Aggregate>>;
  readonly groupBy: readonly string[];
  readonly having: readonly Readonly<Record<string, unknown>>[];
  readonly orderBy: readonly Readonly<Record<string, string>>[];
  readonly limit?: number;
  readonly offset?: number;
}

/** One join, as the run time records it. */
export interface QueryJoin {
  readonly relation: string;
  readonly left: boolean;
  /** The related entity's active filters, then the join's own `where`. */
  readonly conditions: readonly object[];
}
