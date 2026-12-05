/**
 * Lazy Drizzle declarations and stable Promise model/transaction compatibility APIs.
 * @packageDocumentation
 */
export { activateDrizzleService } from "./activate.js";
export type { DrizzleActivationOptions } from "./activation.types.js";
export type { DatabaseConnection } from "./entry-client.js";
export { defineModel } from "./model.js";
export { defineDrizzleService } from "./service.js";
export type {
  ApplicationEnv,
  BaseOperations,
  DatabaseContext,
  DeleteArgs,
  DrizzleCapability,
  DrizzleOverrides,
  DrizzleServiceDescriptor,
  FindManyArgs,
  FindOneArgs,
  InsertArgs,
  ModelDescriptor,
  ModelExtensionContext,
  Row,
  TableOverrides,
  TableZodSchemas,
  Update,
  UpdateArgs,
  UpsertArgs,
  Where,
} from "./types.js";
