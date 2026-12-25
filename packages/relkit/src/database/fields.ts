/**
 * The field builder `t` that `defineEntity` passes to an entity's field callback. Each call returns
 * a frozen field or relation description; nothing here touches MikroORM or a connection, so
 * `relkit check` can load entity files without loading the ORM. The database service turns these
 * descriptions into MikroORM metadata when it opens (`entity-metadata.ts`).
 */
import type {
  BelongsTo,
  BelongsToOptions,
  Field,
  FieldDefault,
  FieldKind,
  FieldSpec,
  GeneratedKeyFlags,
  HasMany,
  JsonValue,
  RequiredFlags,
} from "./fields.types.js";
import type { FieldBuilder, TimestampFields } from "./entity.types.js";

/**
 * Wraps a field description in its modifiers.
 * @param spec - The run-time description.
 * @returns A frozen field whose modifiers return new fields.
 */
function field<Value, Flags extends RequiredFlags | GeneratedKeyFlags>(
  spec: FieldSpec,
): Field<Value, Flags> {
  const next = (patch: Partial<FieldSpec>) => field(Object.freeze({ ...spec, ...patch }));
  return Object.freeze({
    spec,
    unique: () => next({ unique: true }),
    index: () => next({ index: true }),
    primary: () => next({ primary: true, unique: true }),
    default: (value: FieldDefault) => next({ default: value }),
    nullable: () => next({ nullable: true }),
    column: (name: string) => {
      if (typeof name !== "string" || name === "") throw new TypeError("column name must be set");
      return next({ column: name });
    },
  }) as never;
}

/**
 * Starts a field of one kind with no flags.
 * @param kind - The column kind.
 * @param extra - Kind-specific settings.
 * @returns The required field.
 */
function base<Value>(kind: FieldKind, extra: Partial<FieldSpec> = {}): Field<Value, RequiredFlags> {
  return field(
    Object.freeze({ kind, nullable: false, unique: false, primary: false, index: false, ...extra }),
  );
}

/**
 * Builds the `createdAt` and `updatedAt` pair.
 * @returns Two datetime fields set on insert, the second also on update.
 */
function timestamps(): TimestampFields {
  return {
    createdAt: field(
      Object.freeze({
        kind: "datetime",
        nullable: false,
        unique: false,
        primary: false,
        index: false,
        generated: "now",
      }),
    ),
    updatedAt: field(
      Object.freeze({
        kind: "datetime",
        nullable: false,
        unique: false,
        primary: false,
        index: false,
        generated: "now-update",
      }),
    ),
  } as never;
}

/**
 * Declares a `belongsTo` relation.
 * @param target - The related entity.
 * @param options - Nullability, column name and delete rule.
 * @returns The relation description.
 */
function belongsTo<Target, Nullable extends boolean = false>(
  target: Target,
  options: BelongsToOptions<Nullable> = {},
): BelongsTo<Target, Nullable> {
  if (target === undefined || target === null)
    throw new TypeError(
      "belongsTo needs an entity; write the relation as () => t.belongsTo(Entity)",
    );
  return Object.freeze({
    relation: "belongsTo",
    target,
    nullable: (options.nullable ?? false) as Nullable,
    ...(options.column === undefined ? {} : { column: options.column }),
    ...(options.onDelete === undefined ? {} : { onDelete: options.onDelete }),
  });
}

/**
 * Declares a `hasMany` relation, the inverse of the target's `belongsTo`.
 * @param target - The related entity.
 * @param inverse - The name of the target's `belongsTo` that points back.
 * @returns The relation description.
 */
function hasMany<Target>(target: Target, inverse: string): HasMany<Target> {
  if (target === undefined || target === null)
    throw new TypeError(
      "hasMany needs an entity; write the relation as () => t.hasMany(Entity, field)",
    );
  if (typeof inverse !== "string" || inverse === "")
    throw new TypeError("hasMany needs the name of the inverse belongsTo");
  return Object.freeze({ relation: "hasMany", target, inverse });
}

/**
 * A `string` field that holds an identifier, compared exactly on every database. An entity of
 * RelKit's own takes it in place of `t.string`, which keeps MySQL's comparison: another one would
 * change the columns applications have.
 * @param options - The column's length.
 * @returns The required field.
 * @example userId: exactString()
 */
export function exactString(
  options: { readonly length?: number } = {},
): Field<string, RequiredFlags> {
  return base<string>("string", { ...options, exact: true });
}

/** The builder passed to every entity's field callback. */
export const fieldBuilder: FieldBuilder = Object.freeze({
  id: (kind?: "uuid" | "objectId") =>
    kind === "objectId"
      ? field(
          Object.freeze({
            kind: "objectId",
            nullable: false,
            unique: true,
            primary: true,
            index: false,
            generated: "objectId",
          }),
        )
      : kind === "uuid"
        ? field(
            Object.freeze({
              kind: "uuid",
              nullable: false,
              unique: true,
              primary: true,
              index: false,
              generated: "uuid",
            }),
          )
        : field(
            Object.freeze({
              kind: "integer",
              nullable: false,
              unique: true,
              primary: true,
              index: false,
              generated: "increment",
            }),
          ),
  integer: () => base<number>("integer"),
  bigint: () => base<bigint>("bigint"),
  float: () => base<number>("float"),
  decimal: () => base<string>("decimal"),
  string: (options?: { readonly length?: number }) =>
    base<string>("string", options?.length === undefined ? {} : { length: options.length }),
  text: () => base<string>("text"),
  boolean: () => base<boolean>("boolean"),
  datetime: () => base<Date>("datetime"),
  date: () => base<string>("date"),
  json: () => base<JsonValue>("json"),
  uuid: () => base<string>("uuid"),
  vector: (dimensions: number, options?: { readonly precision?: "full" | "half" }) => {
    if (!Number.isSafeInteger(dimensions) || dimensions < 1 || dimensions > 16_000)
      throw new TypeError("vector dimensions must be an integer from 1 to 16000");
    const precision = options?.precision ?? "full";
    if (precision !== "full" && precision !== "half")
      throw new TypeError('vector precision must be "full" or "half"');
    return base<number[]>("vector", {
      dimensions,
      ...(precision === "half" ? { half: true } : {}),
    });
  },
  enum: (values: readonly string[]) => {
    if (
      !Array.isArray(values) ||
      values.length === 0 ||
      values.some((value) => typeof value !== "string")
    )
      throw new TypeError("enum needs a non-empty list of strings");
    return base<string>("enum", { values: Object.freeze([...values]) });
  },
  timestamps,
  belongsTo,
  hasMany,
}) as FieldBuilder;
