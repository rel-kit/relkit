/**
 * `relkit/database`: the `database` entries the core package provides, entities, and the types of
 * their rows and repositories. Nothing here loads MikroORM; the database service loads it when it
 * opens.
 */
export { sqlite } from "./sqlite.js";
export type { SqliteAdapter, SqliteOptions } from "./sqlite.js";
export { defineEntity } from "./define-entity.js";
export { defineDatabase } from "./define-database.js";
export { defineView } from "./define-view.js";
export type { View, ViewOptions, ViewRepository } from "./define-view.types.js";
export { DatabaseError } from "./database-errors.js";
export { raw, sql } from "./sql.js";
export { queryBuilder } from "./query-builder.js";
export type { QueryBuilder } from "./query-builder.js";
export { avg, count, max, min, sum } from "./query-aggregates.js";
export type {
  Aggregate,
  AggregateKind,
  Having,
  QueryOrder,
  QueryPath,
  RelationTarget,
  Selected,
  Selection,
  SqlEntity,
} from "./query-builder.types.js";
export type { SqlParameter, SqlStatement } from "./sql.types.js";
export type { DatabaseErrorCode } from "./database-errors.js";
export type {
  Database,
  DatabaseCapability,
  DatabaseService,
  DefineDatabaseOptions,
} from "./define-database.types.js";
export type { EntityOptions, ViewKind } from "./define-entity.types.js";
export type { EntityFilter, FilterParams } from "./entity-filters.types.js";
export type { EntityHooks } from "./entity-hooks.types.js";
export type { NearestRow } from "./nearest.types.js";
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
  GeneratedKeyFlags,
  HasMany,
  JsonValue,
  ObjectIdKeyFlags,
  RelationOnDelete,
  RequiredFlags,
  WithFlags,
} from "./fields.types.js";
export type { ImportedRepositories, ImportedRepository } from "./imported-entities.types.js";
export type {
  EntityRepository,
  FieldOperators,
  FindManyArgs,
  FindManyResult,
  FindPageArgs,
  Page,
  Pagination,
  FindOneArgs,
  OrderBy,
  Repository,
  Where,
  WithRelations,
} from "./repository.types.js";
