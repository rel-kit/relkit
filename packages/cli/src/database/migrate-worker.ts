/**
 * The worker of `relkit db migrate create | up | down | status`. It runs in the application's
 * root with its environment, loads the application and the chosen database service, checks the
 * migration folder, runs one subcommand through `relkit/database/server`, and writes one
 * secret-safe result to the file the CLI staged. Expected failures carry their code and exit;
 * anything else is `RELKIT_DB_MIGRATE_FAILED` with no driver text.
 */
import { mkdir, open } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { isMainModule } from "../compiler/discovery/evaluator-child-framing.js";
import {
  appModule,
  databaseServices,
  driverSources,
  loadApplication,
  selectService,
  usage,
} from "./migrate-application.js";
import { bindMigrationImports } from "./migrate-imports.js";
import { preflightHistory } from "./migrate-history.js";
import { MigrateFailure, type MigrateAction, type MigrateResponse } from "./migrate.schemas.js";
import { resultDirectory } from "./worker-result.js";

/** The parsed arguments: the subcommand and its flags. */
interface MigrateArgs {
  readonly action: MigrateAction;
  readonly flags: ReadonlyMap<string, string | true>;
}

/**
 * Reads the arguments the CLI forwarded.
 * @param args - `<action> [--flag [value]]...`.
 * @returns The subcommand and its flags.
 */
function parse(args: readonly string[]): MigrateArgs {
  const [action, ...rest] = args;
  if (action !== "create" && action !== "up" && action !== "down" && action !== "status")
    throw usage("Expected relkit db migrate create | up | down | status.");
  const flags = new Map<string, string | true>();
  for (let index = 0; index < rest.length; index += 1) {
    const flag = rest[index]!.replace(/^--/, "");
    const value = rest[index + 1];
    if (["initial", "check", "adopt-tables"].includes(flag)) flags.set(flag, true);
    else if (value !== undefined) (flags.set(flag, value), (index += 1));
  }
  return { action, flags };
}

/**
 * Runs one subcommand.
 * @param root - The application root.
 * @param args - The parsed arguments.
 * @returns The success result.
 */
async function execute(root: string, args: MigrateArgs): Promise<MigrateResponse> {
  const text = (name: string) => {
    const value = args.flags.get(name);
    return typeof value === "string" ? value : undefined;
  };
  const application = await loadApplication(root);
  const services = await databaseServices(root);
  const target = selectService(services, text("database"));
  // Each import's entities join the service it is bound to, before its migrations open (Labs).
  await bindMigrationImports(root, application, services);
  const server = await appModule(root, "relkit/database/server", "relkit");
  let connection: { adapterId: string; path?: string };
  try {
    connection = server.databaseEntryConnection(
      application,
      (target.service as { capability: { connection?: string } }).capability.connection,
      process.env,
    );
  } catch (error) {
    throw usage(error instanceof Error ? error.message : "The database entry cannot be resolved.");
  }
  if (connection === undefined)
    throw usage("Add a database entry to defineApp, such as database: { default: sqlite() }.");
  if (
    connection.adapterId === "sqlite" &&
    (connection.path === undefined || connection.path === ":memory:")
  )
    throw usage("Set DATABASE_PATH to the persistent SQLite file you intend to migrate.");
  // SQLite creates the file, not its folder.
  if (connection.adapterId === "sqlite")
    await mkdir(dirname(resolve(root, connection.path!)), { recursive: true });
  const migrationPath = relative(root, target.folder) || ".";
  const list = await preflightHistory(target.folder, migrationPath);
  const drivers = await driverSources(root, connection.adapterId);
  const { openMigrations } = await appModule(root, "relkit/database/server", "relkit");
  const migrations = await openMigrations(target.service, {
    connection,
    ...drivers,
    folder: target.folder,
    list,
  });
  try {
    const base = {
      ok: true as const,
      command: `db migrate ${args.action}` as const,
      database: target.id,
      dialect: connection.adapterId as "sqlite",
      migrationPath,
    };
    switch (args.action) {
      case "create": {
        const created = await migrations
          .create({
            name: text("name"),
            initial: args.flags.has("initial"),
            // The imported tables an existing table may hold the rows of (Labs).
            imported: server.importedTablesOf?.(target.service) ?? [],
            adoptTables: args.flags.has("adopt-tables"),
          })
          .catch((error: unknown) => {
            // An adoption refusal names tables and migrations only, so its message is reported.
            if (error instanceof Error && error.name === "MigrationAdoptionRefused")
              throw new MigrateFailure({
                code: "RELKIT_DB_MIGRATE_FAILED",
                exitCode: 1,
                message: error.message,
              });
            throw error;
          });
        return {
          ...base,
          ...(created.file === undefined ? {} : { file: created.file }),
          ...(created.recorded === undefined ? {} : { recorded: created.recorded }),
          ...(created.existing === undefined ? {} : { existing: true }),
          ...(created.adopted === undefined ? {} : { adopted: [...created.adopted] }),
          ...(created.beside === undefined ? {} : { beside: [...created.beside] }),
        };
      }
      case "up":
        return { ...base, applied: [...(await migrations.up({ to: text("to") }))] };
      case "down":
        return { ...base, reverted: [...(await migrations.down({ to: text("to") }))] };
      case "status": {
        const status = await migrations.status();
        if (!args.flags.has("check")) return { ...base, ...status };
        if (status.pending.length > 0)
          throw new MigrateFailure({
            code: "RELKIT_DB_MIGRATION_PENDING",
            exitCode: 1,
            message: `${target.id} has ${status.pending.length} pending migration(s): ${status.pending.join(", ")}. Run relkit db migrate up.`,
          });
        if (await migrations.drift())
          throw new MigrateFailure({
            code: "RELKIT_DB_SCHEMA_DRIFT",
            exitCode: 1,
            message: `The entities of ${target.id} differ from the schema its migrations record. Run relkit db migrate create.`,
          });
        return { ...base, ...status, drift: false };
      }
    }
  } finally {
    await migrations.close();
  }
}

if (import.meta.main ?? isMainModule(import.meta.url)) {
  const directory = await resultDirectory(process.argv[2]);
  const output = await open(join(directory, "result.json"), "wx", 0o600);
  try {
    let result: MigrateResponse;
    try {
      result = await execute(process.cwd(), parse(process.argv.slice(3)));
    } catch (error) {
      result =
        error instanceof MigrateFailure
          ? { ok: false, code: error.code, message: error.message, exitCode: error.exitCode }
          : {
              ok: false,
              code: "RELKIT_DB_MIGRATE_FAILED",
              message:
                "Migration failed. Check the database entry and the migration's SQL; it was not retried. On SQLite and Postgres the failed migration was rolled back; MySQL commits each schema statement at once, so its statements before the failing one stay applied.",
              exitCode: 1,
            };
    }
    await output.writeFile(JSON.stringify(result));
    process.exitCode = result.ok ? 0 : result.exitCode;
  } finally {
    await output.close();
  }
}
