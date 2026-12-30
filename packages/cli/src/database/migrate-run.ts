/**
 * One run of `relkit db migrate`: loads the application and the chosen database service, checks the
 * migration folder, and runs one subcommand through `relkit/database/server`.
 */
import { mkdir } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { CliFailureError } from "../cli-errors.js";
import { fail, failWith, recordOf } from "../cli-failure.js";
import { appModule } from "./application-modules.js";
import {
  databaseServices,
  driverSources,
  loadApplication,
  selectService,
  usage,
  type DatabaseTarget,
} from "./migrate-application.js";
import { notStarted, stoppedRun } from "./migrate-failure.js";
import { leavesTransaction, migrationNames, preflightHistory } from "./migrate-history.js";
import { bindMigrationImports } from "./migrate-imports.js";
import type { MigrateAction, MigrateSuccess } from "./migrate.schemas.js";

/** The parsed arguments: the subcommand and its flags. */
export interface MigrateArgs {
  readonly action: MigrateAction;
  readonly flags: ReadonlyMap<string, string | true>;
}

/** The command that runs a migration. */
export interface MigrateHost {
  /** Told the URL of the database before it is opened. */
  readonly opening: (url: string | undefined) => void;
  /** Whether a database in memory will do, for a command that only writes a migration. */
  readonly allowsMemory: boolean;
}

/** The connection of a `database` entry, as `relkit/database/server` resolves it. */
interface EntryConnection {
  readonly adapterId: string;
  readonly path?: string;
  readonly url?: string;
}

/**
 * Runs one subcommand.
 * @param root - The application root.
 * @param args - The parsed arguments.
 * @param host - What the command that runs it allows and is told.
 * @returns The success result.
 * @throws CliFailureError for each failure that says what the run did.
 */
export async function runMigrations(
  root: string,
  args: MigrateArgs,
  host: MigrateHost,
): Promise<MigrateSuccess> {
  const application = await loadApplication(root);
  const services = await databaseServices(root);
  const target = selectService(services, textFlag(args, "database"));
  // Each import's entities join the service it is bound to, before its migrations open (Labs).
  await bindMigrationImports(root, application, services);
  const server = await appModule(root, "relkit/database/server");
  const connection = entryConnection(server, application, target);
  requirePersistentFile(connection, host);
  host.opening(connection.url);
  // SQLite creates the file, not its folder.
  if (connection.adapterId === "sqlite" && !inMemory(connection)) {
    await mkdir(dirname(resolve(root, connection.path!)), { recursive: true });
  }

  const migrationPath = relative(root, target.folder) || ".";
  const list = await preflightHistory(target.folder, migrationPath);
  const drivers = await driverSources(root, connection.adapterId);
  const migrations = await server.openMigrations(target.service, {
    connection,
    ...drivers,
    folder: target.folder,
    list,
  });
  try {
    const progress: Record<"started" | "finished", string[]> = { started: [], finished: [] };
    const onMigration: MigrateWork["onMigration"] = (name, stage) => progress[stage].push(name);
    const work = { args, target, migrations, server, onMigration };
    const done = await runAction(work).catch(async (error: unknown) => {
      if (error instanceof CliFailureError) {
        throw error;
      }

      const { action } = args;
      const { started, finished } = progress;
      if (started.length === 0 && (action === "up" || action === "down")) {
        throw notStarted(action, error);
      }

      const known = list.map(({ name }) => name);
      const failed = list.find(({ name }) => started.includes(name) && !finished.includes(name));
      const run = {
        action,
        dialect: connection.adapterId,
        finished,
        migrations,
        outsideTransaction: failed !== undefined && leavesTransaction(failed.class),
        written: async () =>
          (await migrationNames(target.folder)).filter((name) => !known.includes(name)),
      };
      throw await stoppedRun(run, error);
    });

    return {
      ok: true,
      command: `db migrate ${args.action}`,
      database: target.id,
      dialect: connection.adapterId as "sqlite",
      migrationPath,
      ...done,
    };
  } finally {
    // The run is over: a connection that does not close neither undoes it nor explains it.
    await migrations.close().catch(() => undefined);
  }
}

function textFlag({ flags }: MigrateArgs, name: string): string | undefined {
  const value = flags.get(name);

  return typeof value === "string" ? value : undefined;
}

function entryConnection(
  server: Record<string, any>,
  application: object,
  target: DatabaseTarget,
): EntryConnection {
  const { capability } = target.service as { capability: { connection?: string } };
  const connection = resolved(() =>
    server.databaseEntryConnection(application, capability.connection, process.env),
  );
  if (connection === undefined) {
    throw usage("Add a database entry to defineApp, such as database: { default: sqlite() }.");
  }

  return connection;
}

function requirePersistentFile(connection: EntryConnection, { allowsMemory }: MigrateHost): void {
  if (connection.adapterId === "sqlite" && inMemory(connection) && !allowsMemory) {
    throw usage("Set DATABASE_PATH to the persistent SQLite file you intend to migrate.");
  }
}

function inMemory({ path }: EntryConnection): boolean {
  return path === undefined || path === ":memory:";
}

/** A missing variable or an unknown entry is a mistake of the configuration, with its own words. */
function resolved(read: () => EntryConnection | undefined): EntryConnection | undefined {
  try {
    return read();
  } catch (error) {
    throw failWith(recordOf(error, "RELKIT_DB_CONFIG"), 2);
  }
}

/** What a subcommand adds to the result. */
type Done = Omit<MigrateSuccess, "ok" | "command" | "database" | "dialect" | "migrationPath">;

interface MigrateWork {
  readonly args: MigrateArgs;
  readonly target: DatabaseTarget;
  readonly migrations: any;
  readonly server: Record<string, any>;
  /** Told each migration of the run as it starts and once it finished. */
  readonly onMigration: (name: string, stage: "started" | "finished") => void;
}

function runAction({ args, target, migrations, server, onMigration }: MigrateWork): Promise<Done> {
  const to = textFlag(args, "to");
  const actions: Readonly<Record<MigrateAction, () => Promise<Done>>> = {
    create: () => createMigration(args, target, migrations, server),
    up: async () => ({ applied: [...(await migrations.up({ to, onMigration }))] }),
    down: async () => ({ reverted: [...(await migrations.down({ to, onMigration }))] }),
    status: () => readStatus(args, target, migrations),
  };

  return actions[args.action]();
}

async function createMigration(
  args: MigrateArgs,
  target: DatabaseTarget,
  migrations: any,
  server: Record<string, any>,
): Promise<Done> {
  const options = {
    name: textFlag(args, "name"),
    initial: args.flags.has("initial"),
    // The imported tables an existing table may hold the rows of (Labs).
    imported: server.importedTablesOf?.(target.service) ?? [],
    adoptTables: args.flags.has("adopt-tables"),
  };
  const created = await migrations.create(options).catch(refusedAdoption);

  return {
    ...(created.file === undefined ? {} : { file: created.file }),
    ...(created.recorded === undefined ? {} : { recorded: created.recorded }),
    ...(created.existing === undefined ? {} : { existing: true }),
    ...(created.adopted === undefined ? {} : { adopted: [...created.adopted] }),
    ...(created.beside === undefined ? {} : { beside: [...created.beside] }),
  };
}

/** Names a refused adoption. The refusal says itself what to run, and it wrote nothing. */
function refusedAdoption(error: Error): never {
  if (error.name === "MigrationAdoptionRefused") {
    throw fail("RELKIT_DB_MIGRATE_FAILED", error.message);
  }

  throw error;
}

async function readStatus(
  args: MigrateArgs,
  target: DatabaseTarget,
  migrations: any,
): Promise<Done> {
  const status = await migrations.status();
  if (!args.flags.has("check")) {
    return status;
  } else if (status.pending.length > 0) {
    throw fail(
      "RELKIT_DB_MIGRATION_PENDING",
      `${target.id} has ${status.pending.length} pending migration(s): ${status.pending.join(", ")}.`,
    );
  } else if (await migrations.drift()) {
    throw fail(
      "RELKIT_DB_SCHEMA_DRIFT",
      `The entities of ${target.id} differ from the schema its migrations record.`,
    );
  }

  return { ...status, drift: false };
}
