/**
 * The migrations of one database service, for `relkit db migrate`, the migrate entry of a build and
 * the server's readiness check. It opens the service as the server does, registers MikroORM's
 * Migrator on that instance with RelKit's settings, and keeps RelKit's own tables (`relkit_*`) and
 * the log of a database Drizzle created (adopted with `create --initial`) out of every diff. Files
 * are discovered in the service's folder for the CLI; a build passes the migrations it lists
 * instead. The snapshot of the last recorded schema sits in the folder as `.snapshot.json` and is
 * written only by `create`, never by `up` or `down`, so a server on a read-only filesystem can
 * migrate. On Postgres, `up` and `down` hold a session lock, so two runs started together apply
 * each migration once; each migration runs in its own transaction there, so a non-transactional
 * one (a concurrent index build) runs outside any.
 */
import type { Migrator } from "@mikro-orm/migrations";
import { activateDatabaseService } from "./activate-database.js";
import { AUDIT_TABLE } from "./audit-entity.js";
import type { DatabaseActivation } from "./activate-database.types.js";
import type { DatabaseService } from "./define-database.types.js";
import { relkitMigrationGenerator } from "./migration-generator.js";
import { withMigrationLock } from "./migration-lock.js";
import { withMigrationProgress } from "./migration-progress.js";
import { adoptExisting, adoptionRefused, entityTables } from "./migration-adopt.js";
import { type AdoptionPlan, planAdoption } from "./migration-adopt-plan.js";
import type {
  CreatedMigration,
  Migrations,
  MigrationRunOptions,
  MigrationsOptions,
  MigrationStatus,
} from "./migrations.types.js";

/**
 * Tables no generated migration creates, changes or drops: RelKit's jobs and events tables under the
 * entry's prefix, and `__drizzle_migrations`, the log of a database Drizzle created before adoption.
 * The audit trail's table carries RelKit's prefix too, and is the exception: it is an entity of the
 * service, so the application's migrations create and change it.
 * @param prefix - The entry's table prefix.
 * @returns MikroORM's `skipTables`.
 */
export function skippedTables(prefix = "relkit"): (string | RegExp)[] {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [new RegExp(`^(?!${AUDIT_TABLE}$)${escaped}_`), "__drizzle_migrations"];
}

/**
 * Opens the migrations of a service.
 * @param service - The declaration from `defineDatabase`.
 * @param options - The entry, the driver sources, and the folder or the build's list.
 * @returns The migrations; the caller closes them.
 * @throws TypeError when the entry cannot be opened.
 */
export async function openMigrations(
  service: DatabaseService<any, any>,
  options: MigrationsOptions,
): Promise<Migrations> {
  const active = await activateDatabaseService(service, options);
  return migrationsOf(active, options);
}

/**
 * The migrations of an open service, on its own connection: the server checks them at startup
 * without a second connection, which SQLite must not open in one process.
 * @param active - The open service.
 * @param options - Its entry, and the folder or the build's list.
 * @returns The migrations; `close` closes the service.
 */
export async function migrationsOf(
  active: DatabaseActivation<object>,
  options: Pick<MigrationsOptions, "folder" | "list"> & {
    readonly connection?: { readonly tablePrefix?: string };
  },
): Promise<Migrations> {
  // MongoDB has no schema diff: its migrations come with its driver package.
  if (active.dialect === "mongo") {
    if (active.driverModule?.migrations === undefined)
      throw new TypeError("The MongoDB driver module has no migrations: update @relkit/mongodb");
    return active.driverModule.migrations(active, {
      ...(options.folder === undefined ? {} : { folder: options.folder }),
      ...(options.list === undefined ? {} : { list: options.list }),
    });
  }
  const { Migrator: MigratorClass } = await import("@mikro-orm/migrations");
  // The adoption plan of the `create` in progress, and the `up` statements its file holds.
  let adoption: AdoptionPlan | undefined;
  let written: readonly string[] | undefined;
  const { orm } = active;
  const folder = options.folder;
  orm.config.set("migrations", {
    ...orm.config.get("migrations"),
    ...(folder === undefined ? {} : { path: folder, pathTs: folder }),
    ...(options.list === undefined ? {} : { migrationsList: [...options.list] as never }),
    emit: "ts",
    // This service's own generator, so two services migrating in one process keep their plans apart.
    generator: relkitMigrationGenerator({
      adoption: () => adoption,
      written: (up) => (written = up),
    }),
    snapshot: folder !== undefined,
    snapshotName: ".snapshot",
    snapshotOnMigrate: false,
    silent: true,
    // Under the session lock, a concurrent index build cannot run beside an open run transaction.
    ...(active.dialect === "postgres" ? { allOrNothing: false } : {}),
  });
  orm.config.set("schemaGenerator", {
    ...orm.config.get("schemaGenerator"),
    skipTables: skippedTables(options.connection?.tablePrefix),
    // A database Drizzle created keeps its log in the `drizzle` schema on Postgres; adoption leaves it.
    ignoreSchema: ["drizzle"],
  });
  // The schema generator reads its options once, when it is built, and opening the service built
  // it already: without this, a diff against the live database (no snapshot yet) drops the tables
  // above, such as an adopted database's Drizzle log.
  (orm.schema as unknown as { options: object }).options = orm.config.get("schemaGenerator");
  MigratorClass.register(orm);
  const migrator = orm.migrator as unknown as Migrator;
  // MikroORM's own discovery: the folder's files, or the build's list.
  const discovery = migrator as unknown as {
    discoverMigrations(): Promise<readonly { readonly name: string }[]>;
  };
  const known = async () => {
    await migrator.getPending();
    return (await discovery.discoverMigrations()).map((item) => item.name.replace(/\.[jt]s$/, ""));
  };
  const needFolder = () => {
    if (folder === undefined)
      throw new TypeError("Creating a migration needs the service's folder");
  };
  const status = async (): Promise<MigrationStatus> => {
    const names = await known();
    const executed = (await migrator.getExecuted()).map((row) => row.name.replace(/\.[jt]s$/, ""));
    const applied = new Set(executed);
    return {
      executed,
      pending: names.filter((name) => !applied.has(name)),
      unknown: executed.filter((name) => !names.includes(name)),
    };
  };
  return Object.freeze({
    create: async (
      create: {
        name?: string;
        initial?: boolean;
        imported?: readonly { readonly table: string; readonly source: string }[];
        adoptTables?: boolean;
      } = {},
    ): Promise<CreatedMigration> => {
      needFolder();
      if (create.initial === true) {
        // The folder already holds the first migration: record it on a database that has its tables.
        const current = await status();
        if (current.executed.length > 0)
          throw adoptionRefused(
            `The database already records applied migrations (${current.executed.join(", ")}); --initial only adopts one with none. Run relkit db migrate create for a change.`,
          );
        if (current.pending.length > 0) return adoptExisting(orm, migrator, current.pending[0]!);
        // MikroORM refuses an initial migration over only some of the tables, with an error that
        // reaches the command as a plain failure; the refusal names the missing ones.
        const { tables, present } = await entityTables(orm);
        const missing = tables.filter((table) => !present.includes(table));
        if (present.length > 0 && missing.length > 0)
          throw adoptionRefused(
            `The database has only some tables of the entities: ${missing.join(", ")} do not exist. --initial adopts a database that matches the entities: leave out the new entities and audit: true, adopt it, then add them back and run relkit db migrate create.`,
          );
      } else {
        // A first migration diffs the live database: on tables made before RelKit's migrations it
        // would rebuild them, so such a database is adopted first.
        const current = await status();
        const { present } =
          current.executed.length + current.pending.length === 0
            ? await entityTables(orm)
            : { present: [] };
        if (present.length > 0)
          throw adoptionRefused(
            `The database already has tables of the entities (${present.join(", ")}) and records no migration. Adopt it first with relkit db migrate create --initial, then create this migration.`,
          );
      }
      // An imported table that takes over an existing one is renamed, with --adopt-tables (Labs).
      const plan = await planAdoption(orm, migrator, { dialect: active.dialect, ...create });
      written = undefined;
      adoption = plan;
      const result = await migrator
        .create(folder, false, create.initial === true, create.name)
        .finally(() => (adoption = undefined));
      // Nothing written takes nothing over: the summary names adoptions only with a file.
      if (result.fileName === "") return { statements: 0 };
      const adopted = adoptedOf(plan);
      const name = result.fileName.replace(/\.[jt]s$/, "");
      return {
        file: result.fileName,
        statements: (written ?? result.diff.up).filter((statement) => statement.trim() !== "")
          .length,
        ...(create.initial === true ? { recorded: (await status()).executed.includes(name) } : {}),
        ...adopted,
      };
    },
    up: (up: MigrationRunOptions = {}) =>
      withMigrationLock(orm, active.dialect, async (transaction) => {
        const ran = await withMigrationProgress(migrator, up, () =>
          migrator.up({
            ...(up.to === undefined ? {} : { to: up.to }),
            ...(transaction === undefined ? {} : { transaction: transaction as never }),
          }),
        );
        return ran.map((item) => item.name);
      }),
    down: (down: MigrationRunOptions = {}) =>
      withMigrationLock(orm, active.dialect, async (transaction) => {
        const ran = await withMigrationProgress(migrator, down, () =>
          migrator.down({
            ...(down.to === undefined ? {} : { to: down.to }),
            ...(transaction === undefined ? {} : { transaction: transaction as never }),
          }),
        );
        return ran.map((item) => item.name);
      }),
    status,
    drift: () => migrator.checkSchema(),
    close: () => active.close(),
  });
}

/**
 * The tables a written migration took over, as the result names them.
 * @param plan - The adoption plan of the `create`.
 * @returns `adopted` when it renames them, `beside` when it created the imported tables beside them.
 */
function adoptedOf(plan: AdoptionPlan | undefined): Pick<CreatedMigration, "adopted" | "beside"> {
  if (plan === undefined) return {};
  if (plan.rename) return { adopted: plan.adoptions };
  return { beside: plan.adoptions };
}
