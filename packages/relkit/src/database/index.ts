/**
 * `relkit/database`: the `database` entries the core package provides, entities, and the types of
 * their rows and repositories. Nothing here loads MikroORM; the database service loads it when it
 * opens.
 */
export { sqlite } from "./sqlite.js";
export type { SqliteAdapter, SqliteOptions } from "./sqlite.js";
export { defineEntity } from "./define-entity.js";
export type { EntityOptions } from "./define-entity.types.js";
export type {
  Entity,
  FieldBuilder,
  Insert,
  KeyWhere,
  PrimaryKeyOf,
  Row,
  TimestampFields,
  Update,
} from "./entity.types.js";
export type {
  BelongsTo,
  Field,
  FieldFlags,
  FieldKind,
  HasMany,
  JsonValue,
  RelationOnDelete,
} from "./fields.types.js";
export type {
  EntityRepository,
  FieldOperators,
  FindManyArgs,
  FindOneArgs,
  OrderBy,
  Repository,
  Where,
  WithRelations,
} from "./repository.types.js";
