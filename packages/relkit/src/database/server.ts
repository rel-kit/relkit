/**
 * `relkit/database/server`: what the generated server, `@relkit/testing` and RelKit's own packages
 * use to open a database service. Applications do not import it; they receive `context.database`.
 */
export { activateDatabaseService } from "./activate-database.js";
export type {
  DatabaseActivation,
  DatabaseActivationOptions,
  DriverModule,
} from "./activate-database.types.js";
export { databaseEntryConnection } from "./database-connection.js";
export type { DatabaseConnection } from "./database-connection.js";
export { databaseRuntimeOf } from "./define-database.js";
export { entityRuntimeOf } from "./define-entity.js";
export { mongoSearchIndexes } from "./vector-mongo.js";
export type { MongoSearchIndex } from "./vector-mongo.types.js";
export { sessionOf } from "./database-context.js";
export { databaseTables } from "./database-tables.js";
export type { DatabaseTables, TableShape } from "./database-tables.js";
export type { DatabaseDialect, SessionPort } from "./session.types.js";
export {
  openDatabaseInvocation,
  runDatabaseInvocation,
  transactionModeOf,
} from "./database-invocation.js";
export type {
  DatabaseInvocation,
  DatabaseInvocationOptions,
  DatabaseInvocationReport,
  TransactionModeSource,
} from "./database-invocation.types.js";
export { openInvocationSession } from "./invocation-session.js";
export {
  CAUSAL_COOKIE,
  CAUSAL_HEADER,
  formatCausalToken,
  parseCausalToken,
  requestCausalPositions,
  withCausalToken,
} from "./causal-token.js";
export type { CausalPositions } from "./causal-token.js";
export { causalKeys } from "./causal-keys.js";
export type { CausalKeys, CausalSecrets } from "./causal-keys.js";
export type { InvocationRouting, ReplicaSet, RouteReason } from "./replica-session.js";
export type { InvocationSession } from "./invocation-session.types.js";
export { createHeldSends, uuidv7 } from "./held-sends.js";
export type { HeldSend, HeldSendOutcome, HeldSendReport } from "./held-sends.types.js";
export { applyMigrations, checkMigrations } from "./migration-check.js";
export type { BuiltMigration, MigrationCheck } from "./migration-check.js";
export { openMigrations } from "./migration-runner.js";
export { describeEntity } from "./entity-description.js";
export { importedTablesOf } from "./imported-entities.js";
export type { EntityDescription } from "./entity-description.js";
export type {
  CreatedMigration,
  ListedMigration,
  Migrations,
  MigrationsOptions,
  MigrationRunOptions,
  MigrationStatus,
} from "./migrations.types.js";
