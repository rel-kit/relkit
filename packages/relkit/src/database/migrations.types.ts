/** The options and results of the migrations of one database service. */
import type { TableAdoption } from "./migration-adopt-tables.js";
import type { DatabaseActivationOptions } from "./activate-database.types.js";

/** A migration the build lists: its name and its class. */
export interface ListedMigration {
  /** The name the migration log records: the file name without its extension. */
  readonly name: string;
  /** The migration class the file exports. */
  readonly class: new (...args: never[]) => object;
}

/** How to open the migrations of a service. */
export interface MigrationsOptions extends DatabaseActivationOptions {
  /** The service's migration folder, for `relkit db migrate`: files are discovered there. */
  readonly folder?: string;
  /** The migrations a build lists, in order, for the migrate entry and the server's check. */
  readonly list?: readonly ListedMigration[];
}

/** What `create` wrote. */
export interface CreatedMigration {
  /** The file name, or undefined when the entities match the last recorded schema. */
  readonly file?: string;
  /** How many statements its `up` runs. */
  readonly statements: number;
  /** For `--initial`: whether the tables existed, so the migration was recorded as applied. */
  readonly recorded?: boolean;
  /** For `--initial`: the folder already held the migration, so nothing was written. */
  readonly existing?: true;
  /** With `adoptTables`: the imported tables renamed from existing ones (Labs). */
  readonly adopted?: readonly TableAdoption[];
  /** Without it: the imported tables created beside an existing table of their rows (Labs). */
  readonly beside?: readonly TableAdoption[];
}

/** Where a service's migrations stand. */
export interface MigrationStatus {
  /** Applied migrations, in the order they ran. */
  readonly executed: readonly string[];
  /** Known migrations not applied yet, in order. */
  readonly pending: readonly string[];
  /** Applied migrations this folder or build does not know, such as after a rolled-back deploy. */
  readonly unknown: readonly string[];
}

/** How far one run goes, and what it tells its caller. */
export interface MigrationRunOptions {
  /** The last migration of the run. */
  readonly to?: string;
  /**
   * Told each migration as it starts and once it finished. The failure of a later migration can
   * still undo a finished one, on a database that runs them all in one transaction.
   */
  readonly onMigration?: (name: string, stage: "started" | "finished") => void;
}

/** The migrations of one open database service. */
export interface Migrations {
  /** Writes one migration from the entity diff, or the initial migration of an existing schema. */
  readonly create: (options?: {
    readonly name?: string;
    readonly initial?: boolean;
    /** Each imported table with the package's table name, which an existing table may hold (Labs). */
    readonly imported?: readonly { readonly table: string; readonly source: string }[];
    /** Renames those existing tables instead of creating the imported ones beside them (Labs). */
    readonly adoptTables?: boolean;
  }) => Promise<CreatedMigration>;
  /** Applies the pending migrations, up to `to`; returns the names applied. */
  readonly up: (options?: MigrationRunOptions) => Promise<readonly string[]>;
  /** Reverts applied migrations down to `to`, or the last one; returns the names reverted. */
  readonly down: (options?: MigrationRunOptions) => Promise<readonly string[]>;
  /** The applied, pending and unknown migrations. */
  readonly status: () => Promise<MigrationStatus>;
  /** Whether the entities differ from the last recorded schema. */
  readonly drift: () => Promise<boolean>;
  /** Closes the connection. */
  readonly close: () => Promise<void>;
}
