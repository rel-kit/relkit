/**
 * Emits `migrateRelkitDatabases` into the server entry: it applies the pending migrations the build
 * lists for each `relkit/database` service, from the production install alone, and prints one JSON
 * result. `server/migrate.js` runs it for every service; `server/start.js` runs it for `sqlite()`
 * entries before the server starts, since a SQLite file lives on the runtime's volume. Its codes and
 * exits are those of `relkit db migrate up`: 2 for configuration, 1 for a failed migration.
 */

/** The function when the application has no `relkit/database` service: nothing to apply. */
const NOTHING = `
/** Applies nothing: the application has no database service of relkit/database. */
export async function migrateRelkitDatabases() {
  process.stdout.write(JSON.stringify({ ok: true, command: "db migrate up", databases: [] }) + "\\n");
  return 0;
}
`;

/** The function of an application with `relkit/database` services. */
const MIGRATE = `
/**
 * Applies the pending migrations the build lists for each database service of relkit/database and
 * prints one JSON result. With sqliteOnly, only sqlite() entries are migrated (the start entry).
 * Returns the exit code: 0, 2 for a configuration failure, 1 for a failed migration.
 */
export async function migrateRelkitDatabases(options = { sqliteOnly: false }) {
  const print = (value, code) => {
    process.stdout.write(JSON.stringify(value) + "\\n");
    return code;
  };
  const databases = [];
  for (const [id, service] of Object.entries(runtimeManifest.services ?? {})) {
    if (service?.capability?.kind !== "database" || !Array.isArray(service.capability.entities)) continue;
    let connection;
    try {
      connection = relkitDatabase.databaseEntryConnection(runtimeManifest.application, service.capability.connection, process.env);
    } catch (error) {
      return print({ ok: false, code: "RELKIT_DB_CONFIG", message: error instanceof Error ? error.message : "The database entry cannot be resolved.", exitCode: 2 }, 2);
    }
    if (connection === undefined) return print({ ok: false, code: "RELKIT_DB_CONFIG", message: "Add a database entry to defineApp.", exitCode: 2 }, 2);
    if (options.sqliteOnly && connection.adapterId !== "sqlite") continue;
    if (connection.adapterId === "sqlite") {
      if (connection.path === undefined || connection.path === ":memory:")
        return print({ ok: false, code: "RELKIT_DB_CONFIG", message: "Set DATABASE_PATH to the persistent SQLite file of " + id + ".", exitCode: 2 }, 2);
      const { mkdir } = await import("node:fs/promises");
      const { dirname } = await import("node:path");
      try {
        await mkdir(dirname(connection.path), { recursive: true });
      } catch (error) {
        return print({ ok: false, code: "RELKIT_DB_CONFIG", message: "The folder of DATABASE_PATH of " + id + " could not be created.", exitCode: 2, causes: [failureFrom(error, "RELKIT_DB_CONFIG")] }, 2);
      }
    }
    try {
      const applied = await relkitDatabase.applyMigrations(service, runtimeManifest.databaseMigrations?.[id] ?? [], {
        connection,
        sqliteDialect: async (path) => (await loadSqliteDialect()).sqliteDialect(path),
        postgresDriver: () => import(["@relkit/postgres", "database"].join("/")),
        mysqlDriver: () => import(["@relkit/mysql", "database"].join("/")),
        mongoDriver: () => import(["@relkit/mongodb", "database"].join("/")),
      });
      databases.push({ database: id, dialect: connection.adapterId, applied });
    } catch (error) {
      return print({ ok: false, code: "RELKIT_DB_MIGRATE_FAILED", message: "Migration of " + id + " failed. Check the database entry and the migration's SQL; it was not retried. On SQLite and Postgres the failed migration was rolled back, unless it runs outside a transaction; MySQL commits each schema statement at once, so its statements before the failing one stay applied.", exitCode: 1, causes: [failureFrom(error, "RELKIT_DB_MIGRATE_FAILED")] }, 1);
    }
  }
  return print({ ok: true, command: "db migrate up", databases }, 0);
}
`;

/**
 * The source of `migrateRelkitDatabases`.
 * @param relkitDatabase - Whether the application has a `relkit/database` service.
 * @returns Top-level source appended after the activation function.
 */
export function serverMigrateSource(relkitDatabase: boolean): string {
  return relkitDatabase ? MIGRATE : NOTHING;
}
