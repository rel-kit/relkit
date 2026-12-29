/**
 * Creates the migration of an auth change, as `relkit db migrate create --name <name>` would: the
 * service is loaded only now, after the generated entities are on disk, so the migration holds them.
 * It applies nothing.
 */
import { join, relative } from "node:path";
import { CliFailureError } from "../cli-errors.js";
import { notStarted } from "../database/migrate-failure.js";
import { runMigrations } from "../database/migrate-run.js";

/**
 * Writes one migration for the service.
 * @param root - The application root.
 * @param database - The service's folder name.
 * @param name - The name added to the migration's file name.
 * @param opening - Told the URL of the database before it is opened.
 * @returns The migration file relative to the root, or undefined when the schema did not change.
 * @throws CliFailureError with the code and exit status of the failed migration.
 */
export async function createServiceMigration(
  root: string,
  database: string,
  name: string,
  opening: (url: string | undefined) => void,
): Promise<string | undefined> {
  const flags = new Map([
    ["database", database],
    ["name", name],
  ]);
  try {
    const { file, migrationPath } = await runMigrations(
      root,
      { action: "create", flags },
      { opening, allowsMemory: true },
    );

    return file === undefined ? undefined : relative(root, join(root, migrationPath, file));
  } catch (error) {
    throw error instanceof CliFailureError ? error : notStarted("create", error);
  }
}
