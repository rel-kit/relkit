/** Packaged finite native edge: user diagnostics stay captured, only a safe result is published. */
import { open } from "node:fs/promises";
import { join, resolve } from "node:path";
import { resultDirectory } from "./worker-result.js";
import { loadMigrationConfig } from "./migration-config.js";
import { migrateServer, migrateSqlite, preflightHistory } from "./migration-execute.js";
import { serverMigrationCount } from "./migration-server-count.js";
import {
  MigrationFailure,
  type MigrationConfig,
  type MigrationResponse,
} from "./migration.schemas.js";
import { isMainModule } from "../compiler/discovery/evaluator-child-framing.js";

async function execute(): Promise<MigrationResponse> {
  const root = process.cwd();
  const configPath = resolve(root, process.argv[2] ?? "drizzle.config.ts");
  const config = await loadMigrationConfig(root, configPath);
  const migrationPath = resolve(root, config.out);
  const history = await preflightHistory(root, migrationPath);
  const applied =
    config.dialect === "sqlite"
      ? await migrateSqlite(root, config, migrationPath)
      : await migrateCounted(root, config, configPath);
  return {
    ok: true,
    command: "db migrate",
    dialect: config.dialect,
    configPath,
    migrationPath,
    history,
    ...(applied === undefined ? {} : { applied }),
  };
}

/**
 * Runs drizzle-kit for a server dialect between two reads of the migration log.
 * @param root - Application root.
 * @param config - Validated configuration.
 * @param configPath - Selected configuration file.
 * @returns Migrations applied, or undefined when the log could not be read both times.
 */
async function migrateCounted(
  root: string,
  config: MigrationConfig,
  configPath: string,
): Promise<number | undefined> {
  const before = await serverMigrationCount(root, config);
  await migrateServer(root, configPath);
  if (before === undefined) return undefined;
  const after = await serverMigrationCount(root, config);
  return after === undefined || after < before ? undefined : after - before;
}

if (import.meta.main ?? isMainModule(import.meta.url)) {
  const directory = await resultDirectory(process.argv[3]);
  const output = await open(join(directory, "result.json"), "wx", 0o600);
  try {
    let result: MigrationResponse;
    try {
      result = await execute();
    } catch (error) {
      result =
        error instanceof MigrationFailure
          ? { ok: false, code: error.code, message: error.message, exitCode: error.exitCode }
          : {
              ok: false,
              code: "RELKIT_DB_MIGRATE_FAILED",
              message:
                "Migration failed. Inspect the selected configuration and SQL; statements were not retried and rollback is not guaranteed.",
              exitCode: 1,
            };
    }
    await output.writeFile(JSON.stringify(result));
    process.exitCode = result.ok ? 0 : result.exitCode;
  } finally {
    await output.close();
  }
}
