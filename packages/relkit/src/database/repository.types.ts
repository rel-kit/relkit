/**
 * The repository of one entity: RelKit's method names and arguments, and the `where`, `orderBy`
 * and `populate` shapes RelKit declares and tests. `update`, `delete` and `upsert` take a
 * complete unique key (`KeyWhere`); reads take any filter. `extend` methods are typed against this
 * interface, and a replacement must keep the built-in method's signature.
 */
import type {
  BelongsToKeys,
  FieldsOf,
  HasManyKeys,
  Insert,
  KeyWhere,
  MethodsOf,
  Row,
  Simplify,
  Update,
} from "./entity.types.js";
import type { BelongsTo, Field, HasMany } from "./fields.types.js";
import type { NearestRow } from "./nearest.types.js";
import type { FilterParams } from "./entity-filters.types.js";

/** Comparison operators on one field: the complete list a `where` takes. */
export interface FieldOperators<Value> {
  readonly $eq?: Value;
  readonly $ne?: Value;
  readonly $in?: readonly Value[];
  readonly $nin?: readonly Value[];
  readonly $gt?: Value;
  readonly $gte?: Value;
  readonly $lt?: Value;
  readonly $lte?: Value;
  readonly $like?: string;
  readonly $ilike?: string;
  readonly $exists?: boolean;
}

/**
 * A read filter: equality or operators per field, combined with `$and`, `$or` and `$not`. A field
 * whose value is `undefined` is dropped; `null` matches a null column.
 */
export type Where<E> = {
  readonly [K in keyof Row<E>]?: Row<E>[K] | FieldOperators<Row<E>[K]> | undefined;
} & {
  readonly $and?: readonly Where<E>[];
  readonly $or?: readonly Where<E>[];
  readonly $not?: Where<E>;
};

/** Ordering by one or more fields of the entity. */
export type OrderBy<E> = { readonly [K in keyof Row<E>]?: "asc" | "desc" };

/** The names of an entity's relations. */
export type RelationNames<E> = (BelongsToKeys<FieldsOf<E>> | HasManyKeys<FieldsOf<E>>) & string;

/** The row of a populated relation. */
type PopulatedValue<Entry> = Entry extends () => BelongsTo<infer T, infer N>
  ? Row<T> | (N extends true ? null : never)
  : Entry extends () => HasMany<infer T>
    ? Row<T>[]
    : never;

/**
 * A row with the relations of `populate` loaded, one level deep. The row's own keys are mapped
 * one by one, so they stay readable inside a generic replacement whose `P` is not known yet.
 */
export type WithRelations<E, P extends PropertyKey> = {
  [K in keyof Row<E>]: K extends P ? PopulatedValue<FieldsOf<E>[K & keyof FieldsOf<E>]> : Row<E>[K];
} & { [K in Exclude<P, keyof Row<E>> & keyof FieldsOf<E>]: PopulatedValue<FieldsOf<E>[K]> };

/** The arguments of `findOne` and `findOneOrFail`. */
export interface FindOneArgs<E, P extends RelationNames<E>> {
  readonly where: Where<E>;
  readonly populate?: readonly P[];
  /** Shown with the call's statements in the trace, such as `"orders.overdue"`. */
  readonly label?: string;
  /** Filters this call turns on or off, or gives params (Labs). */
  readonly filters?: FilterParams<E>;
}

/** The arguments of `findMany` that return rows. */
export interface FindManyArgs<E, P extends RelationNames<E>> {
  readonly where?: Where<E>;
  readonly orderBy?: OrderBy<E> | readonly OrderBy<E>[];
  readonly populate?: readonly P[];
  /** At most 1000; 100 when it is left out. */
  readonly limit?: number;
  readonly offset?: number;
  readonly page?: never;
  readonly perPage?: never;
  /** Shown with the call's statements in the trace, such as `"orders.overdue"`. */
  readonly label?: string;
  /** Filters this call turns on or off, or gives params (Labs). */
  readonly filters?: FilterParams<E>;
}

/** The page props of `findMany`: `page` from 1, `perPage` up to 100 and 20 by default. */
export interface Pagination {
  readonly page: number;
  readonly perPage?: number;
}

/** The arguments of `findMany` that return a page. */
export interface FindPageArgs<E, P extends RelationNames<E>> {
  readonly where?: Where<E>;
  readonly orderBy?: OrderBy<E> | readonly OrderBy<E>[];
  readonly populate?: readonly P[];
  /** The page number, from 1. */
  readonly page: number | undefined;
  /** Rows per page: 20 by default, at most 100. */
  readonly perPage?: number | undefined;
  readonly limit?: never;
  readonly offset?: never;
  /** Shown with the call's statements in the trace, such as `"orders.overdue"`. */
  readonly label?: string;
  /** Filters this call turns on or off, or gives params (Labs). */
  readonly filters?: FilterParams<E>;
}

/**
 * A page of rows: the rows, the number of rows the filter selects, and where the page sits.
 * @typeParam E - The entity.
 * @typeParam R - The row shape.
 */
// E only picks the default row shape: a page of one entity is structurally a page of its rows.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export interface Page<E, R = Row<E>> {
  readonly rows: R[];
  /** Every row the `where` selects. */
  readonly total: number;
  readonly page: number;
  readonly perPage: number;
  /** The number of the last page; 1 when there are no rows. */
  readonly lastPage: number;
  /** The next page number, or `null` on the last page and past it. */
  readonly nextPage: number | null;
}

/** The populated relations a `findMany` argument names. */
type PopulateOf<A> = "populate" extends keyof A
  ? A extends { readonly populate?: readonly (infer P)[] }
    ? P & PropertyKey
    : never
  : never;

/**
 * What `findMany` returns: a page when `page` is a number, rows when it is absent, and either
 * when it may be `undefined`.
 */
export type FindManyResult<E, A> = "page" extends keyof A
  ? A extends { readonly page?: infer N }
    ? [N] extends [undefined]
      ? WithRelations<E, PopulateOf<A>>[]
      : {} extends Pick<A, "page" & keyof A>
        ? Page<E, WithRelations<E, PopulateOf<A>>> | WithRelations<E, PopulateOf<A>>[]
        : [undefined] extends [N]
          ? Page<E, WithRelations<E, PopulateOf<A>>> | WithRelations<E, PopulateOf<A>>[]
          : Page<E, WithRelations<E, PopulateOf<A>>>
    : WithRelations<E, PopulateOf<A>>[]
  : WithRelations<E, PopulateOf<A>>[];

/**
 * The built-in methods of one entity's repository.
 * @typeParam E - The entity.
 */
export interface Repository<E> {
  /** The first row that matches, or `null`. */
  findOne<const P extends RelationNames<E> = never>(
    args: FindOneArgs<E, P>,
  ): Promise<WithRelations<E, P> | null>;
  /** The first row that matches; rejects when none does. */
  findOneOrFail<const P extends RelationNames<E> = never>(
    args: FindOneArgs<E, P>,
  ): Promise<WithRelations<E, P>>;
  /**
   * The rows that match, at most `limit` (100 by default); with `page`, a page of `perPage` rows
   * and the total.
   */
  findMany<
    const A extends FindManyArgs<E, RelationNames<E>> | FindPageArgs<E, RelationNames<E>> = {},
  >(
    args?: A,
  ): Promise<FindManyResult<E, A>>;
  /** The number of rows that match. */
  count(args?: {
    readonly where?: Where<E>;
    readonly label?: string;
    readonly filters?: FilterParams<E>;
  }): Promise<number>;
  /**
   * The rows nearest to a vector, nearest first, by the field's vector index. On Postgres
   * (pgvector) rows without a vector are left out and each row carries `distance`, lower is closer;
   * on MongoDB (an entity with `t.id("objectId")`) each row carries `score`, higher is closer.
   */
  findNearest(args: {
    readonly field: VectorFieldNames<E>;
    readonly to: readonly number[];
    readonly where?: Where<E>;
    /** At most this many rows; 10 by default, up to 1000. */
    readonly limit?: number;
    readonly label?: string;
    readonly filters?: FilterParams<E>;
  }): Promise<NearestRow<E>[]>;
  /** Inserts one row and returns it with its generated values. */
  insert(args: { readonly data: Insert<E> }): Promise<Row<E>>;
  /** Inserts many rows in one statement; returns the number inserted. */
  insertMany(args: { readonly data: readonly Insert<E>[] }): Promise<number>;
  /** Updates the row of one unique key; returns it, or `null` when it does not exist. */
  update(args: { readonly where: KeyWhere<E>; readonly data: Update<E> }): Promise<Row<E> | null>;
  /** Updates every row that matches in one statement; returns the number changed. */
  updateMany(args: { readonly where: Where<E>; readonly data: Update<E> }): Promise<number>;
  /** Inserts the row of one unique key, or updates it when it exists, in one statement. */
  upsert(args: {
    readonly where: KeyWhere<E>;
    readonly create: Insert<E>;
    readonly update: Update<E>;
  }): Promise<Row<E>>;
  /** Deletes the row of one unique key; returns it, or `null` when it did not exist. */
  delete(args: { readonly where: KeyWhere<E> }): Promise<Row<E> | null>;
  /** Deletes every row that matches in one statement; returns the number deleted. */
  deleteMany(args: { readonly where: Where<E> }): Promise<number>;
}

/** The names of the built-in methods. */
export type BuiltInMethod = keyof Repository<never>;

/**
 * What `extend` may return: a built-in method's name with its exact signature, which replaces it,
 * or any other name, which adds a method. Authoring types intersect the inferred methods with
 * {@link ExtendCheck} instead of constraining them, so a replacement's parameters are typed.
 */
export type ExtendMethods<E> = { readonly [K in BuiltInMethod]?: Repository<E>[K] } & {
  // Not a function type: intersected with a built-in's signature, a second call signature would
  // leave a replacement's parameters without a contextual type.
  readonly [name: string]: {} | null | undefined;
};

/** The signatures a replacement in `extend` must keep. */
export type ExtendCheck<E> = { readonly [K in BuiltInMethod]?: Repository<E>[K] };

/** An entity's repository with its `extend` methods: replacements win, additions are added. */
/** The `t.vector` fields of an entity. */
export type VectorFieldNames<E> = {
  [K in keyof FieldsOf<E>]: FieldsOf<E>[K] extends Field<infer Value, any>
    ? NonNullable<Value> extends number[]
      ? K & string
      : never
    : never;
}[keyof FieldsOf<E>];

export type EntityRepository<E> = Simplify<Omit<Repository<E>, keyof MethodsOf<E>> & MethodsOf<E>>;
