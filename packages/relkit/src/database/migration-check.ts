/**
 * The server's startup check of a database service's migrations: which migrations the build lists
 * that the database has not applied (the server stays not ready, `RELKIT_DB_MIGRATION_PENDING`), and
 * which applied ones the build does not list (after a rolled-back deploy; the server is ready and
 * warns once, `RELKIT_DB_MIGRATION_UNKNOWN`). It reads the migration log on the service's own
 * connection and applies nothing.
 */
import type { DatabaseActivation } from "./activate-database.types.js";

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
  const list = listed.map(({ name, module }) => {
    const found = Object.values(module).find(
      (value) => typeof value === "function" && typeof value.prototype?.up === "function",
    );
    if (found === undefined) throw new TypeError(`Migration ${name} exports no migration class`);
    return { name, class: found as new (...args: never[]) => object };
  });
  const migrations = await migrationsOf(active, { list });
  const status = await migrations.status();
  return { pending: status.pending, unknown: status.unknown };
}
