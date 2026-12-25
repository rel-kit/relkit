/**
 * The types of an entity's fields and relations. A field carries its value type and four flags
 * (nullable, has a default, unique, primary key) only at the type level; the row, insert, update
 * and key types of `entity.types.ts` are read from them. A relation is a `belongsTo` or `hasMany`
 * written behind `() =>`, so two entities can name each other without a type cycle.
 */

/** The column kinds RelKit maps to every SQL driver. */
export type FieldKind =
  | "integer"
  | "bigint"
  | "float"
  | "decimal"
  | "string"
  | "text"
  | "boolean"
  | "datetime"
  | "date"
  | "json"
  | "uuid"
  | "objectId"
  | "enum"
  | "vector";

/** How a primary key or field value is produced when an insert leaves it out. */
export type FieldGenerated = "increment" | "uuid" | "objectId" | "now" | "now-update";

/** The type-level flags of one field. */
export interface FieldFlags {
  /** The column accepts `null`. */
  readonly nullable: boolean;
  /** An insert may leave the field out: a default, a generated value or `null`. */
  readonly optional: boolean;
  /** The field alone is a unique key. */
  readonly unique: boolean;
  /** The field is the primary key. */
  readonly primary: boolean;
}

/** The run-time description of one field, read when the database service opens. */
export interface FieldSpec {
  /** The column kind. */
  readonly kind: FieldKind;
  /** The column accepts `null`. */
  readonly nullable: boolean;
  /** The field alone is a unique key. */
  readonly unique: boolean;
  /** The field is the primary key. */
  readonly primary: boolean;
  /** The column has an index. */
  readonly index: boolean;
  /** A literal default, or a function called for each insert. */
  readonly default?: FieldDefault;
  /** How the value is generated when an insert leaves it out. */
  readonly generated?: FieldGenerated;
  /** The column name, when it is pinned. */
  readonly column?: string;
  /** The values of an `enum` field. */
  readonly values?: readonly string[];
  /** The length of a `string` column. */
  readonly length?: number;
  /**
   * A `string` compared exactly on every database, so `Ada` is not `ada`: MySQL's own comparison
   * ignores case and accents. Only the entities RelKit ships set it (Labs).
   */
  readonly exact?: true;
  /** The dimensions of a `vector` column. */
  readonly dimensions?: number;
  /** A `vector` stored at half precision (`halfvec`), which an index takes up to 4,000 dimensions. */
  readonly half?: boolean;
}

/** A literal default value or a factory of one. */
export type FieldDefault = string | number | boolean | null | (() => FieldValue);

/** A value a field can hold. */
export type FieldValue = string | number | bigint | boolean | Date | null | JsonValue;

/** A JSON value stored in a `json` field. */
export type JsonValue =
  string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/** Replaces some flags of a flag set. */
export type WithFlags<F extends FieldFlags, Patch extends Partial<FieldFlags>> = {
  readonly [K in keyof FieldFlags]: K extends keyof Patch ? NonNullable<Patch[K]> : F[K];
};

/**
 * One field of an entity. Each modifier returns a new field.
 * @typeParam Value - The value a row holds.
 * @typeParam Flags - Nullability, optionality and key flags.
 */
export interface Field<Value, Flags extends FieldFlags> {
  /** Type-level value and flags; never present at run time. */
  readonly "~field"?: { readonly value: Value; readonly flags: Flags };
  /** The run-time description. */
  readonly spec: FieldSpec;
  /** Makes the field a unique key on its own. */
  unique(): Field<Value, WithFlags<Flags, { unique: true }>>;
  /** Adds an index on the column. */
  index(): Field<Value, Flags>;
  /** Makes the field the primary key. */
  primary(): Field<Value, WithFlags<Flags, { primary: true; unique: true }>>;
  /** Gives the field a default, so an insert may leave it out. */
  default(value: Value | (() => Value)): Field<Value, WithFlags<Flags, { optional: true }>>;
  /** Lets the field hold `null`; an insert may leave it out. */
  nullable(): Field<Value | null, WithFlags<Flags, { nullable: true; optional: true }>>;
  /** Pins the column name. */
  column(name: string): Field<Value, Flags>;
}

/** The flags of a new required field. */
export interface RequiredFlags {
  readonly nullable: false;
  readonly optional: false;
  readonly unique: false;
  readonly primary: false;
}

/** The flags of a generated primary key. */
export interface GeneratedKeyFlags {
  readonly nullable: false;
  readonly optional: true;
  readonly unique: true;
  readonly primary: true;
}

/** The flags of a MongoDB ObjectId primary key: its type marks the entity as a MongoDB entity. */
export interface ObjectIdKeyFlags extends GeneratedKeyFlags {
  readonly objectId: true;
}

/** A field whose value and flags are not known: the constraint of field maps. */
export type AnyField = Field<any, FieldFlags>;

/**
 * A `belongsTo` relation: the row holds the related row's primary key under the relation's name.
 * @typeParam Target - The related entity.
 * @typeParam Nullable - Whether the relation may be empty.
 */
export interface BelongsTo<Target, Nullable extends boolean = false> {
  readonly relation: "belongsTo";
  /** The related entity. */
  readonly target: Target;
  /** The relation may be empty; an insert may leave it out. */
  readonly nullable: Nullable;
  /** The foreign-key column name, when it is pinned. */
  readonly column?: string;
  /** What the database does to this row when the related row is deleted. */
  readonly onDelete?: RelationOnDelete;
}

/**
 * A `hasMany` relation: the inverse side of the target's `belongsTo`; rows never hold it.
 * @typeParam Target - The related entity.
 */
export interface HasMany<Target> {
  readonly relation: "hasMany";
  /** The related entity. */
  readonly target: Target;
  /** The name of the target's `belongsTo` that points back. */
  readonly inverse: string;
}

/** What a foreign key does when the referenced row is deleted. */
export type RelationOnDelete = "cascade" | "set null" | "set default" | "restrict" | "no action";

/** Options of `t.belongsTo`. */
export interface BelongsToOptions<Nullable extends boolean> {
  /** The relation may be empty. */
  readonly nullable?: Nullable;
  /** The foreign-key column name. */
  readonly column?: string;
  /** What the database does when the related row is deleted. */
  readonly onDelete?: RelationOnDelete;
}

/** A relation written behind `() =>`. */
export type RelationThunk = () => BelongsTo<any, boolean> | HasMany<any>;

/** One entry of an entity's field map. */
export type FieldEntry = AnyField | RelationThunk;

/**
 * The constraint of the field map an entity's callback returns. It is `object` per entry, not
 * {@link FieldEntry}: checking a relation thunk against `() => BelongsTo` would resolve its
 * return type while the entity's own type is still being inferred, which breaks every cycle.
 * `defineEntity` checks the entries at run time.
 */
export type FieldMap = Readonly<Record<string, object>>;
