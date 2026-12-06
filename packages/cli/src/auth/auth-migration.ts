/**
 * Creates the migration of an auth change through `relkit/database/migrations`, as
 * `relkit db migrate create --name <name>` would: the service is loaded only now, after the
 * generated entities are on disk, so the migration holds them. It applies nothing.
 */
import { mkdir } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import {
  appModule,
  databaseServices,
  driverSources,
  loadApplication,
  selectService,
} from "../database/migrate-application.js";
import { preflightHistory } from "../database/migrate-history.js";
import { MigrateFailure } from "../database/migrate.schemas.js";
import { AuthCommandFailure } from "./auth.schemas.js";

/**
 * Writes one migration for the service.
 * @param root - The application root.
 * @param database - The service's folder name.
 * @param name - The name added to the migration's file name.
 * @returns The migration file relative to the root, or undefined when the schema did not change.
 * @throws AuthCommandFailure carrying the migrate failure's code.
 */
export async function createServiceMigration(
  root: string,
  database: string,
  name: string,
): Promise<string | undefined> {
  try {
    const application = await loadApplication(root);
    const target = selectService(await databaseServices(root), database);
    const server = await appModule(root, "relkit/database/server", "relkit");
    const capability = (target.service as { capability: { connection?: string } }).capability;
    const connection = server.databaseEntryConnection(
      application,
      capability.connection,
      process.env,
    ) as { adapterId: string; path?: string } | undefined;
    if (connection === undefined)
      throw new AuthCommandFailure({
        code: "RELKIT_DB_CONFIG",
        exitCode: 2,
        message: "Add a database entry to defineApp, such as database: { default: sqlite() }.",
      });
    if (
      connection.adapterId === "sqlite" &&
      connection.path !== undefined &&
      connection.path !== ":memory:"
    )
      await mkdir(dirname(resolve(root, connection.path)), { recursive: true });
    const list = await preflightHistory(target.folder, relative(root, target.folder) || ".");
    const { openMigrations } = await appModule(root, "relkit/database/migrations", "relkit");
    const migrations = await openMigrations(target.service, {
      connection,
      ...(await driverSources(root, connection.adapterId)),
      folder: target.folder,
      list,
    });
    try {
      const created = (await migrations.create({ name })) as { file?: string };
      return created.file === undefined
        ? undefined
        : relative(root, resolve(target.folder, created.file));
    } finally {
      await migrations.close();
    }
  } catch (error) {
    if (error instanceof MigrateFailure)
      throw new AuthCommandFailure({
        code: error.code as never,
        exitCode: error.exitCode,
        message: error.message,
      });
    throw error;
  }
}
