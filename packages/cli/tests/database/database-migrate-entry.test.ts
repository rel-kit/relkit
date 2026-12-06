/**
 * The build's migration entries on throwaway applications: the SQLite step of `server/start.js`
 * migrates a service on a `sqlite()` entry that is not the default, and applies nothing on a
 * Postgres entry, which is migrated before deploy by `server/migrate.js`.
 */
import { expect, test } from "bun:test";
import { join } from "node:path";
import { databaseApp, run, serviceSource, write } from "./database-migrate.fixture.js";

const cli = join(import.meta.dir, "../../dist/bin.js");

/**
 * Builds an application and runs the start entry's SQLite step alone.
 * @param root - The application root.
 * @param env - Its environment.
 * @returns The step's JSON result and exit code.
 */
async function sqliteStep(root: string, env: Record<string, string>) {
  const built = Bun.spawnSync([process.execPath, cli, "build"], {
    cwd: root,
    env: { ...process.env, ...env },
  });
  if (built.exitCode !== 0)
    throw new Error(`relkit build failed: ${built.stdout.toString()}${built.stderr.toString()}`);
  const step = Bun.spawnSync(
    [
      process.execPath,
      "-e",
      'const { migrateRelkitDatabases } = await import("./.relkit/build/server/index.js"); process.exitCode = await migrateRelkitDatabases({ sqliteOnly: true });',
    ],
    { cwd: root, env: { ...process.env, ...env } },
  );
  return {
    code: step.exitCode,
    json: JSON.parse(step.stdout.toString().trim().split("\n").at(-1)!),
  };
}

test("the start entry migrates a sqlite() entry that is not the default", async () => {
  const root = await databaseApp();
  await write(
    root,
    "relkit.config.ts",
    `import { defineApp, defineEnv } from "relkit/config";\nimport { sqlite } from "relkit/database";\nexport default defineApp({ env: defineEnv({}), database: { default: sqlite(), archive: sqlite() } });\n`,
  );
  await write(
    root,
    "src/services/store/service.ts",
    serviceSource().replace("defineDatabase({", "defineDatabase({ default: true,"),
  );
  await write(
    root,
    "src/services/archive/service.ts",
    serviceSource().replace("defineDatabase({", 'defineDatabase({ connection: "archive",'),
  );
  const env = {
    DATABASE_PATH: join(root, "data/main.sqlite"),
    ARCHIVE_DATABASE_PATH: join(root, "data/archive.sqlite"),
  };
  for (const database of ["store", "archive"])
    expect((await run(root, ["db", "migrate", "create", "--database", database], env)).code).toBe(
      0,
    );
  const step = await sqliteStep(root, env);
  expect(step.code).toBe(0);
  expect(step.json.databases.map((item: { database: string }) => item.database).sort()).toEqual([
    "archive",
    "store",
  ]);
  for (const item of step.json.databases) expect(item.applied).toHaveLength(1);
}, 240_000);

test("the start entry applies nothing on a Postgres entry", async () => {
  const root = await databaseApp("postgres");
  const env = { DATABASE_URL: "postgres://nobody:unused@127.0.0.1:1/none" };
  // The migration is written offline from the snapshot of an earlier one; no database is reached.
  await write(root, "src/services/store/migrations/.keep", "");
  const step = await sqliteStep(root, env);
  expect(step).toMatchObject({ code: 0, json: { ok: true, databases: [] } });
}, 240_000);
