/**
 * The entity type and the row shapes read from it. `defineEntity` captures the field map that the
 * entity's callback returns, its unique keys and its `extend` methods; `Row`, `Insert`, `Update`
 * and `KeyWhere` are computed from that map. Relations stay behind `() =>`, and only the related
 * entity's primary key is read through them, so entities that name each other type-check.
 */
import type {
  AnyField,
  BelongsTo,
  BelongsToOptions,
  Field,
  FieldMap,
  GeneratedKeyFlags,
  ObjectIdKeyFlags,
  HasMany,
  JsonValue,
  RequiredFlags,
} from "./fields.types.js";
import type { EntitySchemas } from "./entity-schema.types.js";

/** Flattens an intersection for readable hover types. */
export type Simplify<T> = { [K in keyof T]: T[K] } & {};

/**
 * An entity: a table, its fields and relations, and its repository methods.
 * @typeParam Name - The entity name.
 * @typeParam Fields - The field map its callback returns.
 * @typeParam Keys - The composite unique keys of `options.uniques`.
 * @typeParam Methods - The methods its `extend` returns.
 * @typeParam Filters - The named filters of `options.filters`.
 */
export interface Entity<
  Name extends string = string,
  Fields extends FieldMap = FieldMap,
  Keys extends readonly (readonly string[])[] = readonly [],
  Methods = {},
  Filters = {},
> {
  readonly kind: "entity";
  /** The entity name, such as `User`. */
  readonly name: Name;
  /** Type-level fields, keys, methods and filters; never present at run time. */
  readonly "~entity"?: {
    readonly fields: Fields;
    readonly keys: Keys;
    readonly methods: Methods;
    readonly filters: Filters;
  };
  /** Standard Schema values of its row, insert, update, key and page payloads. */
  readonly schema: EntitySchemas<Entity<Name, Fields, Keys, Methods>>;
}

/** Any entity. */
export type AnyEntity = Entity<string, any, any, any, any>;

/** The field map of an entity. */
export type FieldsOf<E> = E extends { readonly "~entity"?: { readonly fields: infer F } }
  ? F
  : never;

/** The composite unique keys of an entity. */
export type KeysOf<E> = E extends { readonly "~entity"?: { readonly keys: infer K } } ? K : never;

/** The `extend` methods of an entity. */
export type MethodsOf<E> = E extends { readonly "~entity"?: { readonly methods: infer M } }
  ? M
  : never;

/** The named filters of an entity. */
export type FiltersOf<E> = E extends { readonly "~entity"?: { readonly filters: infer F } }
  ? F
  : {};

/** The keys of a field map whose entries are plain fields. */
type PlainKeys<F> = { [K in keyof F]: F[K] extends AnyField ? K : never }[keyof F];

/** The keys of a field map whose entries are `belongsTo` relations. */
export type BelongsToKeys<F> = {
  [K in keyof F]: F[K] extends () => BelongsTo<any, boolean> ? K : never;
}[keyof F];

/** The keys of a field map whose entries are `hasMany` relations. */
export type HasManyKeys<F> = {
  [K in keyof F]: F[K] extends () => HasMany<any> ? K : never;
}[keyof F];

/** The value type of the primary key of an entity. */
export type PrimaryKeyOf<E> = {
  [K in keyof FieldsOf<E>]: FieldsOf<E>[K] extends Field<infer V, infer Flags>
    ? Flags["primary"] extends true
      ? V
      : never
    : never;
}[keyof FieldsOf<E>];

/** The value a row holds for one entry of a field map. */
type ValueOf<Entry> =
  Entry extends Field<infer V, any>
    ? V
    : Entry extends () => BelongsTo<infer T, infer N>
      ? PrimaryKeyOf<T> | (N extends true ? null : never)
      : never;

/** Whether an insert may leave an entry out. */
type IsOptional<Entry> =
  Entry extends Field<any, infer Flags>
    ? Flags["optional"]
    : Entry extends () => BelongsTo<any, infer N>
      ? N
      : true;

/** What a query returns: plain fields, and a `belongsTo` relation as the related row's key. */
export type Row<E> = Simplify<{
  [K in PlainKeys<FieldsOf<E>> | BelongsToKeys<FieldsOf<E>>]: ValueOf<FieldsOf<E>[K]>;
}>;

/** The keys an insert must set. */
type RequiredInsertKeys<F> = {
  [K in PlainKeys<F> | BelongsToKeys<F>]: IsOptional<F[K]> extends true ? never : K;
}[PlainKeys<F> | BelongsToKeys<F>];

/** The keys an insert may leave out. */
type OptionalInsertKeys<F> = Exclude<PlainKeys<F> | BelongsToKeys<F>, RequiredInsertKeys<F>>;

/** What `insert({ data })` takes: a field with a default or a generated value is optional. */
export type Insert<E> = Simplify<
  { [K in RequiredInsertKeys<FieldsOf<E>>]: ValueOf<FieldsOf<E>[K]> } & {
    [K in OptionalInsertKeys<FieldsOf<E>>]?: ValueOf<FieldsOf<E>[K]>;
  }
>;

/** The primary-key field names of an entity. */
export type PrimaryKeyNames<E> = {
  [K in keyof FieldsOf<E>]: FieldsOf<E>[K] extends Field<any, infer Flags>
    ? Flags["primary"] extends true
      ? K
      : never
    : never;
}[keyof FieldsOf<E>];

/** What `update({ data })` takes: every field optional, without the primary key. */
export type Update<E> = Simplify<{
  [K in Exclude<PlainKeys<FieldsOf<E>> | BelongsToKeys<FieldsOf<E>>, PrimaryKeyNames<E>>]?: ValueOf<
    FieldsOf<E>[K]
  >;
}>;

/** The single-field unique keys of an entity, the primary key included. */
type UniqueNames<E> = {
  [K in keyof FieldsOf<E>]: FieldsOf<E>[K] extends Field<any, infer Flags>
    ? Flags["unique"] extends true
      ? K
      : never
    : never;
}[keyof FieldsOf<E>];

/** One key of a row, with its row values. */
type KeyObject<E, Names extends PropertyKey> = Simplify<{
  [K in Names & keyof Row<E>]: Exclude<Row<E>[K], null>;
}>;

/**
 * The `where` of `update`, `delete` and `upsert`: the primary key, one unique field, or one
 * composite unique key of `options.uniques`, complete.
 */
export type KeyWhere<E> =
  | { [K in UniqueNames<E>]: KeyObject<E, K> }[UniqueNames<E>]
  | {
      [I in keyof KeysOf<E> & `${number}`]: KeysOf<E>[I] extends readonly (infer N)[]
        ? KeyObject<E, N & PropertyKey>
        : never;
    }[keyof KeysOf<E> & `${number}`];

/** The `createdAt` and `updatedAt` fields of `t.timestamps()`. */
export interface TimestampFields {
  readonly createdAt: Field<Date, TimestampFlags>;
  readonly updatedAt: Field<Date, TimestampFlags>;
}

/** The flags of a timestamp: set by RelKit, so an insert leaves it out. */
export interface TimestampFlags {
  readonly nullable: false;
  readonly optional: true;
  readonly unique: false;
  readonly primary: false;
}

/** The builder an entity's field callback receives. */
export interface FieldBuilder {
  /** An auto-incremented integer primary key. */
  id(): Field<number, GeneratedKeyFlags>;
  /** A UUID primary key generated on insert. */
  id(kind: "uuid"): Field<string, GeneratedKeyFlags>;
  /**
   * A MongoDB ObjectId primary key, stored as `_id` and returned as its 24-character hex string.
   * Every entity of a `mongo()` entry declares it, and only those entities do.
   */
  id(kind: "objectId"): Field<string, ObjectIdKeyFlags>;
  integer(): Field<number, RequiredFlags>;
  bigint(): Field<bigint, RequiredFlags>;
  float(): Field<number, RequiredFlags>;
  /** An exact decimal, returned as a string so no precision is lost. */
  decimal(): Field<string, RequiredFlags>;
  string(options?: { readonly length?: number }): Field<string, RequiredFlags>;
  text(): Field<string, RequiredFlags>;
  boolean(): Field<boolean, RequiredFlags>;
  datetime(): Field<Date, RequiredFlags>;
  /** A calendar date, as `YYYY-MM-DD`. */
  date(): Field<string, RequiredFlags>;
  json<Value extends JsonValue = JsonValue>(): Field<Value, RequiredFlags>;
  uuid(): Field<string, RequiredFlags>;
  /**
   * An embedding of `dimensions` numbers: `vector(n)` on Postgres (pgvector), `halfvec(n)` with
   * `{ precision: "half" }`. Search it with `findNearest` after declaring a vector index.
   */
  vector(
    dimensions: number,
    options?: { readonly precision?: "full" | "half" },
  ): Field<number[], RequiredFlags>;
  enum<const Values extends readonly [string, ...string[]]>(
    values: Values,
  ): Field<Values[number], RequiredFlags>;
  /** `createdAt` and `updatedAt`, set by RelKit on insert and update. */
  timestamps(): TimestampFields;
  belongsTo<Target, Nullable extends boolean = false>(
    target: Target,
    options?: BelongsToOptions<Nullable>,
  ): BelongsTo<Target, Nullable>;
  hasMany<Target>(target: Target, inverse: string): HasMany<Target>;
}
