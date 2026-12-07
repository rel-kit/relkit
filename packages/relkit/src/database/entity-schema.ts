/**
 * Builds `Entity.schema` when it is first read: object schemas of the row, insert, update, key and
 * page payloads, made with RelKit's `s.object`, so each validates, converts to JSON Schema through
 * `getJsonSchema`, and takes fields of any Standard Schema library in `extend`. Relations are
 * resolved at that point, so every entity they name exists.
 */
import { s } from "../schema/builder.js";
import { createSchema, issue } from "../schema/standard-schema.js";
import type { Schema, StandardSchemaV1 } from "../schema/standard-schema.types.js";
import { entityRuntimeOf } from "./define-entity.js";
import type { EntityRuntime } from "./define-entity.types.js";
import { fieldSchema, type FieldMode } from "./entity-schema-fields.js";
import type { AnyField, BelongsTo, FieldSpec, HasMany } from "./fields.types.js";

/** Child schemas by field name. */
type ShapeMap = Readonly<Record<string, StandardSchemaV1>>;

/** A relation entry, resolved. */
type Relation = BelongsTo<object, boolean> | HasMany<object>;

/**
 * The primary-key field of an entity.
 * @param record - The entity.
 * @returns Its primary field's description.
 */
function primarySpec(record: EntityRuntime): FieldSpec {
  const entry = Object.values(record.fields).find(
    (value) => typeof value !== "function" && (value as AnyField).spec.primary,
  );
  return (entry as AnyField).spec;
}

/**
 * Whether an insert may leave a field out.
 * @param spec - The field.
 * @returns True for a generated, defaulted or nullable field.
 */
function insertOptional(spec: FieldSpec): boolean {
  return spec.generated !== undefined || spec.default !== undefined || spec.nullable;
}

/**
 * The child schemas of one payload.
 * @param record - The entity.
 * @param mode - The payload.
 * @returns The shape.
 */
function payloadShape(record: EntityRuntime, mode: FieldMode): ShapeMap {
  const shape: Record<string, StandardSchemaV1> = {};
  for (const [name, entry] of Object.entries(record.fields)) {
    if (typeof entry === "function") {
      const relation = (entry as () => Relation)();
      if (relation.relation !== "belongsTo") continue;
      const key = { ...primarySpec(entityRuntimeOf(relation.target)), nullable: relation.nullable };
      shape[name] = fieldSchema(
        key,
        mode,
        mode === "update" || (mode === "insert" && relation.nullable),
      );
      continue;
    }
    const spec = (entry as AnyField).spec;
    if (mode === "update" && spec.primary) {
      shape[name] = primaryKeyRejected();
      continue;
    }
    shape[name] = fieldSchema(
      spec,
      mode,
      mode === "update" || (mode === "insert" && insertOptional(spec)),
    );
  }
  return shape;
}

/**
 * The update schema's primary key: absent, or rejected, since `update` cannot change it.
 * @returns A schema that accepts only `undefined`.
 */
function primaryKeyRejected(): StandardSchemaV1 {
  return createSchema(
    (value, path) =>
      value === undefined ? { value } : issue("The primary key cannot be updated", path),
    {
      jsonSchema: () => ({ not: {} }),
      optional: true,
      inputOptional: true,
      outputOptional: true,
    },
  );
}

/**
 * Makes a child schema optional, for `partial`.
 * @param schema - The child.
 * @returns A schema that accepts `undefined` and otherwise delegates.
 */
function optionalOf(schema: StandardSchemaV1): StandardSchemaV1 {
  return s.union([schema, s.literal(undefined)]) as StandardSchemaV1;
}

/**
 * Wraps a shape in an object schema with `pick`, `omit`, `partial` and `extend`.
 * @param shape - The child schemas.
 * @param relations - Builds the shape of `with`, for a row schema.
 * @returns The object schema.
 */
function objectOf(
  shape: ShapeMap,
  relations?: (names: readonly string[]) => ShapeMap,
): Schema<object, object> {
  const base = s.object(shape as Record<string, StandardSchemaV1>) as Schema<object, object>;
  const keep = (test: (name: string) => boolean) =>
    Object.fromEntries(Object.entries(shape).filter(([name]) => test(name)));
  const methods = {
    pick: (...keys: string[]) => objectOf(keep((name) => keys.includes(name))),
    omit: (...keys: string[]) => objectOf(keep((name) => !keys.includes(name))),
    partial: () =>
      objectOf(
        Object.fromEntries(Object.entries(shape).map(([name, child]) => [name, optionalOf(child)])),
      ),
    extend: (extra: ShapeMap) => objectOf({ ...shape, ...extra }),
    ...(relations === undefined
      ? {}
      : { with: (...names: string[]) => objectOf({ ...shape, ...relations(names) }) }),
  };
  return Object.assign(Object.create(base) as Schema<object, object>, methods);
}

/**
 * The page schema of a row schema.
 * @param row - The row schema.
 * @returns The page schema.
 */
function pageOf(row: StandardSchemaV1): Schema<object, object> {
  return s.object({
    rows: s.array(row),
    total: s.number(),
    page: s.number(),
    perPage: s.number(),
    lastPage: s.number(),
    nextPage: s.union([s.number(), s.null()]),
  }) as Schema<object, object>;
}

/**
 * The callable page schema: a schema of a page of rows, and a function of any row schema.
 * @param row - The entity's row schema.
 * @returns The callable schema.
 */
function callablePage(row: StandardSchemaV1): object {
  const schema = pageOf(row) as object;
  const call = (other: StandardSchemaV1) => pageOf(other);
  return new Proxy(call, {
    get: (target, key) => {
      if (key in schema) {
        const value = Reflect.get(schema, key, schema);
        return typeof value === "function" ? value.bind(schema) : value;
      }
      return Reflect.get(target, key);
    },
    has: (target, key) => key in schema || key in target,
  });
}

/**
 * Builds the schemas of one entity.
 * @param entity - The entity.
 * @returns `row`, `insert`, `update`, `id` and `page`.
 */
export function buildEntitySchemas(entity: object): object {
  const record = entityRuntimeOf(entity);
  const rowShape = payloadShape(record, "row");
  const relations = (names: readonly string[]): ShapeMap =>
    Object.fromEntries(
      names.map((name) => {
        const relation = (record.fields[name] as () => Relation)();
        const target = (relation.target as { schema: { row: StandardSchemaV1 } }).schema.row;
        if (relation.relation === "hasMany") return [name, s.array(target)];
        return [name, relation.nullable ? s.union([target, s.null()]) : target];
      }),
    );
  const row = objectOf(rowShape, relations);
  const primary = Object.entries(record.fields).filter(
    ([, entry]) => typeof entry !== "function" && (entry as AnyField).spec.primary,
  );
  return Object.freeze({
    row,
    insert: objectOf(payloadShape(record, "insert")),
    update: objectOf(payloadShape(record, "update")),
    id: objectOf(Object.fromEntries(primary.map(([name]) => [name, rowShape[name]!]))),
    page: callablePage(row),
  });
}
