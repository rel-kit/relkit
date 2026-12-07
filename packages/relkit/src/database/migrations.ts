/**
 * `relkit/database/migrations`: the base class of RelKit's migration files, and how
 * `relkit db migrate`, the migrate entry of a build and the server open a service's migrations.
 * A migration file imports `Migration` from here, so an application needs no MikroORM package of
 * its own. Loading this module loads MikroORM's migrator.
 */
export { Migration } from "@mikro-orm/migrations";
export { openMigrations } from "./migration-runner.js";
export type {
  CreatedMigration,
  ListedMigration,
  Migrations,
  MigrationsOptions,
  MigrationStatus,
} from "./migrations.types.js";
