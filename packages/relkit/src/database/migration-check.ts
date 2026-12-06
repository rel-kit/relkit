/**
 * The server's startup check of a database service's migrations: which migrations the build lists
 * that the database has not applied (the server stays not ready, `RELKIT_DB_MIGRATION_PENDING`), and
 * which applied ones the build does not list (after a rolled-back deploy; the server is ready and
 * warns once, `RELKIT_DB_MIGRATION_UNKNOWN`). It reads the migration log on the service's own
 * connection and applies nothing. `applyMigrations` applies them for the build's migrate entry.
 */
import type { DatabaseActivation, DatabaseActivationOptions } from "./activate-database.types.js";
import type { DatabaseService } from "./define-database.types.js";
import type { ListedMigration } from "./migrations.types.js";

/** A migration the build lists: its name and its imported module. */
export interface BuiltMigration {
  /** The file name without its extension. */
  readonly name: string;
  /** The module namespace; its exported class extends `Migration`. */
  readonly module: Readonly<Record<string, unknown>>;
}

/** What the check found. */
export interface MigrationCheck {
  /** Listed migrations the database has not applied. */
  readonly pending: readonly string[];
  /** Applied migrations the build does not list. */
  readonly unknown: readonly string[];
}

/**
 * Checks an open service against the migrations its build lists.
 * @param active - The open service; it stays open.
 * @param listed - The build's migrations, in order.
 * @returns The pending and unknown migration names.
 */
export async function checkMigrations(
  active: DatabaseActivation<object>,
  listed: readonly BuiltMigration[],
): Promise<MigrationCheck> {
  const { migrationsOf } = await import("./migration-runner.js");
  const migrations = await migrationsOf(active, { list: listedClasses(listed) });
  const status = await migrations.status();
  return { pending: status.pending, unknown: status.unknown };
}

/**
 * The migration classes of the build's list.
 * @param listed - The build's migrations.
 * @returns Names and classes, in order.
 * @throws TypeError for a module with no migration class.
 */
function listedClasses(listed: readonly BuiltMigration[]): ListedMigration[] {
  return listed.map(({ name, module }) => {
    const found = Object.values(module).find(
      (value) => typeof value === "function" && typeof value.prototype?.up === "function",
    );
    if (found === undefined) throw new TypeError(`Migration ${name} exports no migration class`);
    return { name, class: found as ListedMigration["class"] };
  });
}

/**
 * Applies the pending migrations the build lists, for the migrate entry and the start entry. It
 * opens and closes its own connection, and holds RelKit's lock on Postgres.
 * @param service - The declaration from `defineDatabase`.
 * @param listed - The build's migrations, in order.
 * @param options - The entry and the driver sources.
 * @returns The names applied.
 */
export async function applyMigrations(
  service: DatabaseService<any, any>,
  listed: readonly BuiltMigration[],
  options: DatabaseActivationOptions,
): Promise<readonly string[]> {
  const { openMigrations } = await import("./migration-runner.js");
  const migrations = await openMigrations(service, { ...options, list: listedClasses(listed) });
  try {
    return await migrations.up();
  } finally {
    await migrations.close();
  }
}
