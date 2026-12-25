/**
 * Turns RelKit entity records into MikroORM `EntitySchema` values when the database service opens.
 * MikroORM's constructor is passed in, so this module loads no ORM code itself and `relkit check`
 * never reaches it. Relation thunks are called here, once every entity of the service is known; a
 * relation to an entity the service does not register fails with its name.
 */
import type { EntitySchema } from "@mikro-orm/core";
import type { EntityRuntime } from "./define-entity.types.js";
import { exactColumn } from "./dialect-capabilities.js";
import type { DatabaseDialect } from "./session.types.js";
import { entityRuntimeOf } from "./define-entity.js";
import type { AnyField, BelongsTo, FieldKind, FieldSpec, HasMany } from "./fields.types.js";
import { ormFilters } from "./entity-filters.js";
import { viewSchemaOptions } from "./define-view.js";
import { vectorIndexSql, vectorType, type TypeBase } from "./vector-schema.js";

/** MikroORM's `EntitySchema` class, as the opener passes it. */
export type EntitySchemaClass = typeof EntitySchema;

/** A property definition MikroORM's `EntitySchema` reads. */
type PropertyDefinition = Readonly<
  Record<string, string | number | boolean | object | null | undefined>
>;

const COLUMN_TYPES: Readonly<Record<FieldKind, string>> = {
  integer: "integer",
  bigint: "bigint",
  float: "double",
  decimal: "decimal",
  string: "string",
  text: "text",
  boolean: "boolean",
  datetime: "datetime",
  date: "date",
  json: "json",
  uuid: "uuid",
  objectId: "ObjectId",
  enum: "string",
  vector: "string",
};

/**
 * Builds one MikroORM schema per entity, resolving relations among them.
 * @param Schema - MikroORM's `EntitySchema` class.
 * @param entities - The registered entities.
 * @param Base - MikroORM's `Type`, for vector fields on Postgres.
 * @param dialect - The driver of the service's entry: `mongo` takes ObjectId keys and array vectors.
 * @returns The schemas, keyed by entity record.
 * @throws TypeError when a relation names an entity the service does not register.
 */
export function buildEntitySchemas(
  Schema: EntitySchemaClass,
  entities: readonly object[],
  Base?: TypeBase,
  dialect: DatabaseDialect = "sqlite",
): ReadonlyMap<EntityRuntime, EntitySchema> {
  const document = dialect === "mongo";
  const records = entities.map((entity) => entityRuntimeOf(entity));
  const byEntity = new Map(entities.map((entity, index) => [entity, records[index]!]));
  const schemas = new Map<EntityRuntime, EntitySchema>();
  const lookup = (target: object, from: EntityRuntime, key: string): EntitySchema => {
    const record = byEntity.get(target);
    const schema = record === undefined ? undefined : schemas.get(record);
    if (schema === undefined)
      throw new TypeError(
        `Entity ${from.name} relation "${key}" names an entity that this database service does not register`,
      );
    return schema;
  };
  for (const record of records) {
    const properties: Record<string, PropertyDefinition> = {};
    if (document) assertDocumentKey(record);
    for (const [key, entry] of Object.entries(record.fields)) {
      const spec = typeof entry === "function" ? undefined : (entry as AnyField).spec;
      if (spec?.kind === "objectId") {
        if (!document)
          throw new TypeError(
            `Entity ${record.name} field "${key}" is t.id("objectId"), which needs a mongo() entry`,
          );
        // MongoDB keeps the key in `_id`; rows carry it as the hex string under the field's name.
        // MongoDB generates `_id` on insert; `autoincrement` says so to MikroORM without its own
        // ObjectId check, which a server build that bundles another copy of the ORM core can miss.
        properties._id = { type: "ObjectId", primary: true, autoincrement: true };
        properties[key] = { type: "string", serializedPrimaryKey: true };
        continue;
      }
      properties[key] =
        spec === undefined
          ? relationProperty(
              record,
              key,
              entry as () => BelongsTo<object> | HasMany<object>,
              lookup,
            )
          : document && spec.kind === "vector"
            ? { type: "json", ...(spec.nullable ? { nullable: true } : {}) }
            : { ...fieldProperty(record, key, spec, Base), ...exactColumn(spec, dialect) };
    }
    schemas.set(
      record,
      new Schema({
        name: record.name,
        tableName: record.table,
        properties: properties as never,
        filters: ormFilters(record) as never,
        ...viewSchemaOptions(record),
        uniques: record.uniques.map((names) => ({ properties: [...names] as never })),
        indexes: [
          ...record.indexes.map((names) => ({ properties: [...names] as never })),
          // A MongoDB vector index is a search index, which the migration creates.
          ...(document
            ? []
            : record.vectorIndexes.map((index) =>
                vectorIndexSql(record, index, vectorColumn(record, index.on)),
              )),
        ] as never,
      }),
    );
  }
  return schemas;
}

/**
 * Fails an entity of a `mongo()` entry whose primary key is not `t.id("objectId")`.
 * @param record - The entity.
 * @throws TypeError naming the entity and `t.id("objectId")`.
 */
function assertDocumentKey(record: EntityRuntime): void {
  const keys = Object.values(record.fields).filter(
    (entry) => typeof entry !== "function" && (entry as AnyField).spec.primary,
  ) as AnyField[];
  if (keys.length !== 1 || keys[0]!.spec.kind !== "objectId")
    throw new TypeError(
      `Entity ${record.name} opens on a mongo() entry, whose entities take the key t.id("objectId")`,
    );
}

/**
 * Maps one plain field to a MikroORM property.
 * @param record - The owning entity.
 * @param key - The field name.
 * @param spec - The field description.
 * @returns The property definition.
 */
function fieldProperty(
  record: EntityRuntime,
  key: string,
  spec: FieldSpec,
  Base?: TypeBase,
): PropertyDefinition {
  if (spec.kind === "vector" && Base === undefined)
    throw new TypeError(
      `Entity ${record.name} field "${key}" is a vector, which needs MikroORM's Type`,
    );
  // A view's `count(*)` or `sum()` comes back as a string on Postgres; `double` reads a number.
  const view = record.view !== undefined && spec.kind === "integer";
  return {
    type:
      spec.kind === "vector" ? vectorType(Base!, spec) : view ? "double" : COLUMN_TYPES[spec.kind],
    ...(spec.primary ? { primary: true } : {}),
    ...(spec.generated === "increment" ? { autoincrement: true } : {}),
    ...(spec.unique && !spec.primary ? { unique: true } : {}),
    ...(spec.index ? { index: true } : {}),
    ...(spec.nullable ? { nullable: true } : {}),
    ...(spec.length === undefined ? {} : { length: spec.length }),
    ...(spec.kind === "enum" ? { enum: true, items: [...(spec.values ?? [])] } : {}),
    ...columnName(record, key, spec.column),
    ...generatedValue(spec),
  };
}

/**
 * The column of a vector field as MikroORM names it: pinned, preserved, or snake case.
 * @param record - The owning entity.
 * @param key - The field name.
 * @returns The column name.
 */
function vectorColumn(record: EntityRuntime, key: string): string {
  const pinned = (record.fields[key] as AnyField).spec.column;
  if (pinned !== undefined) return pinned;
  return record.columns === "preserve"
    ? key
    : key.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

/**
 * The column name of a field: pinned, preserved, or left to MikroORM's snake-case naming.
 * @param record - The owning entity.
 * @param key - The field name.
 * @param pinned - The pinned name.
 * @returns A `fieldName` setting or nothing.
 */
function columnName(
  record: EntityRuntime,
  key: string,
  pinned: string | undefined,
): PropertyDefinition {
  if (pinned !== undefined) return { fieldName: pinned };
  return record.columns === "preserve" ? { fieldName: key } : {};
}

/**
 * The default or generated value of a field, set by RelKit on insert so a returned row is whole.
 * @param spec - The field description.
 * @returns `default`, `onCreate` and `onUpdate` settings.
 */
function generatedValue(spec: FieldSpec): PropertyDefinition {
  if (spec.generated === "uuid") return { onCreate: () => crypto.randomUUID() };
  if (spec.generated === "now") return { onCreate: () => new Date() };
  if (spec.generated === "now-update")
    return { onCreate: () => new Date(), onUpdate: () => new Date() };
  const value = spec.default;
  if (value === undefined) return {};
  if (typeof value === "function") return { onCreate: value };
  return { default: value, onCreate: () => value };
}

/**
 * Maps a relation thunk to a MikroORM reference.
 * @param record - The owning entity.
 * @param key - The relation name.
 * @param thunk - The relation behind `() =>`.
 * @param lookup - Finds the schema of the related entity.
 * @returns The property definition.
 */
function relationProperty(
  record: EntityRuntime,
  key: string,
  thunk: () => BelongsTo<object> | HasMany<object>,
  lookup: (target: object, from: EntityRuntime, key: string) => EntitySchema,
): PropertyDefinition {
  // Every schema exists by the time MikroORM calls `entity`, so the lookup is deferred to it.
  const first = thunk();
  const target = () => lookup(first.target, record, key);
  if (first.relation === "hasMany") return { kind: "1:m", entity: target, mappedBy: first.inverse };
  return {
    kind: "m:1",
    entity: target,
    ...(first.nullable ? { nullable: true } : {}),
    ...(first.onDelete === undefined ? {} : { deleteRule: first.onDelete }),
    ...(first.column === undefined
      ? record.columns === "preserve"
        ? { fieldName: key }
        : {}
      : { fieldName: first.column }),
  };
}
