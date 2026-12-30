/**
 * The failures of `relkit db migrate create | up | down | status`, each with its code and exit:
 * help in a folder with no application, a missing driver package, an unreadable migration file,
 * `--config` on a subcommand, and several services without `--database`.
 */
import { expect, test } from "bun:test";
import { mkdtemp, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stoppedRun } from "../../src/database/migrate-failure.js";
import { databaseApp, run, serviceSource, write } from "./database-migrate.fixture.js";

test("help needs no application", async () => {
  const empty = await mkdtemp(join(tmpdir(), "relkit-db-help-"));
  try {
    for (const args of [
      ["db", "migrate", "--help"],
      ["db", "migrate", "up", "--help"],
    ]) {
      const child = Bun.spawnSync(
        [process.execPath, join(import.meta.dir, "../../dist/bin.js"), ...args],
        { cwd: empty },
      );
      expect(child.exitCode).toBe(0);
      expect(child.stdout.toString()).toContain("relkit db migrate");
    }
  } finally {
    await rm(empty, { recursive: true, force: true });
  }
}, 60_000);

test("a missing driver is RELKIT_DB_DEPENDENCY", async () => {
  const root = await databaseApp("postgres");
  await unlink(join(root, "node_modules/@relkit/postgres"));
  const result = await run(root, ["db", "migrate", "status"], {
    DATABASE_URL: "postgres://u:secret@127.0.0.1:1/x",
  });
  expect(result).toMatchObject({ code: 2, json: { error: { code: "RELKIT_DB_DEPENDENCY" } } });
  expect(result.json.error.message).toContain("@relkit/postgres");
  expect(JSON.stringify(result.json.error)).toContain("add @relkit/postgres");
  expect(JSON.stringify(result)).not.toContain("secret");
}, 60_000);

test("an unreadable migration is RELKIT_DB_HISTORY and nothing runs", async () => {
  const root = await databaseApp();
  const env = { DATABASE_PATH: join(root, "data/app.sqlite") };
  await write(
    root,
    "src/services/store/migrations/Migration20260101000000_broken.ts",
    "export class Broken extends {",
  );
  const result = await run(root, ["db", "migrate", "up"], env);
  expect(result).toMatchObject({ code: 2, json: { error: { code: "RELKIT_DB_HISTORY" } } });
  expect(result.json.error.message).toContain("Migration20260101000000_broken.ts");
  expect(result.json.error.causes).toHaveLength(1);
}, 60_000);

test("--config on a subcommand is an unknown option that names the command", async () => {
  const root = await databaseApp();
  const result = await run(root, ["db", "migrate", "up", "--config", "relkit.config.ts"], {});
  expect(result.code).toBe(2);
  expect(JSON.stringify(result)).toContain("--config");
  expect(JSON.stringify(result)).toContain("relkit db migrate up");
}, 60_000);

test("several services need --database", async () => {
  const root = await databaseApp();
  await write(root, "src/services/billing/service.ts", serviceSource());
  const env = { DATABASE_PATH: join(root, "data/app.sqlite") };
  const result = await run(root, ["db", "migrate", "status"], env);
  expect(result).toMatchObject({ code: 2, json: { error: { code: "RELKIT_DB_CONFIG" } } });
  expect(result.json.error.message).toContain("billing, store");
  const chosen = await run(root, ["db", "migrate", "status", "--database", "billing"], env);
  expect(chosen).toMatchObject({ code: 0, json: { database: "billing" } });
}, 60_000);

test("a missing subcommand is RELKIT_DB_CONFIG that names the subcommands", async () => {
  const root = await databaseApp();
  const result = await run(root, ["db", "migrate"], {});
  expect(result).toMatchObject({ code: 2, json: { error: { code: "RELKIT_DB_CONFIG" } } });
  expect(result.json.error.message).toContain("create | up | down | status");
}, 60_000);

test("a database that does not answer names the reason and masks the password", async () => {
  const root = await databaseApp("postgres");
  const result = await run(root, ["db", "migrate", "status"], {
    DATABASE_URL: "postgres://u:s3cr3t%21pw@127.0.0.1:1/x",
  });
  expect(result).toMatchObject({
    code: 1,
    json: {
      error: {
        code: "RELKIT_DB_MIGRATE_FAILED",
        causes: [{ code: "RELKIT_CONNECTION_FAILED" }],
      },
    },
  });
  expect(result.json.error.message).toStartWith("The state of the migrations could not be read:");
  expect(JSON.stringify(result)).not.toContain("s3cr3t");
}, 60_000);

test("a failed migration says what was applied, with the error of the database", async () => {
  const root = await databaseApp();
  const env = { DATABASE_PATH: join(root, "data/app.sqlite") };
  const migration = (sql: string) =>
    `import { Migration } from "relkit/database/migrations";\nexport class Broken extends Migration {\n  up() { this.addSql(${JSON.stringify(sql)}); }\n}\n`;
  await write(
    root,
    "src/services/store/migrations/Migration20260101000000_broken.ts",
    migration("insert into nowhere values (1)"),
  );
  const result = await run(root, ["db", "migrate", "up"], env);
  expect(result).toMatchObject({ code: 1, json: { error: { code: "RELKIT_DB_MIGRATE_FAILED" } } });
  expect(result.json.error.message).toContain("No migration was applied:");
  expect(JSON.stringify(result.json.error.causes)).toContain("nowhere");
}, 60_000);

test("a package.json that is not JSON is not a missing package", async () => {
  const root = await databaseApp();
  await rm(join(root, "node_modules/relkit"));
  await write(root, "node_modules/relkit/package.json", "{");
  const result = await run(root, ["db", "migrate", "status"], {});
  expect(result).toMatchObject({
    code: 2,
    json: { error: { code: "RELKIT_PROJECT_MANIFEST_INVALID" } },
  });
}, 60_000);

test("an installed package of another version is not a missing one", async () => {
  const root = await databaseApp();
  await rm(join(root, "node_modules/relkit"));
  await write(
    root,
    "node_modules/relkit/package.json",
    JSON.stringify({ name: "relkit", version: "0.1.0", exports: { ".": "./index.js" } }),
  );
  const result = await run(root, ["db", "migrate", "status"], {});
  expect(result).toMatchObject({
    code: 2,
    json: { error: { code: "RELKIT_DB_DEPENDENCY_VERSION" } },
  });
  expect(result.json.error.message).toContain("relkit 0.1.0");
}, 60_000);

test("a config that does not load names its own error", async () => {
  const root = await databaseApp();
  await write(root, "relkit.config.ts", 'throw new Error("no luck");\n');
  const result = await run(root, ["db", "migrate", "status"], {});
  expect(result).toMatchObject({ code: 2, json: { error: { code: "RELKIT_DB_CONFIG" } } });
  expect(JSON.stringify(result.json.error.causes)).toContain("no luck");
}, 60_000);

test("a folder without a config names the file, and nothing of RelKit", async () => {
  const root = await databaseApp();
  await rm(join(root, "relkit.config.ts"));
  const { code, json } = await run(root, ["db", "migrate", "status"], {});
  expect(code).toBe(2);
  expect(json.error.code).toBe("RELKIT_DB_CONFIG");
  expect(json.error.message).toContain("relkit.config.ts was not found in");
  expect(json.error.causes).toBeUndefined();
}, 60_000);

test.each(["@/platform/db", "~/platform/db", "#platform/db", "src/platform/db"])(
  "an alias that does not resolve, %s, is not a missing package",
  async (alias) => {
    const root = await databaseApp();
    await write(root, "relkit.config.ts", `import ${JSON.stringify(alias)};\nexport default {};\n`);
    const { code, json } = await run(root, ["db", "migrate", "status"], {});
    expect(code).toBe(2);
    expect(json.error.code).toBe("RELKIT_DB_CONFIG");
    expect(json.error.causes).toMatchObject([
      { code: "RELKIT_APP_START_FAILED", where: { file: "relkit.config.ts", line: 1 } },
    ]);
  },
  60_000,
);

test("an application that prints much does not stop the command", async () => {
  const root = await databaseApp();
  const service = join(root, "src/services/store/service.ts");
  await writeFile(service, `console.log("x".repeat(200_000));\n${serviceSource()}`);
  const env = { DATABASE_PATH: join(root, "data/app.sqlite") };
  const result = await run(root, ["db", "migrate", "status"], env);
  expect(result).toMatchObject({ code: 0, json: { ok: true } });
}, 60_000);

test("a migration folder that cannot be read does not count as empty", async () => {
  const root = await databaseApp();
  await write(root, "src/services/store/migrations", "");
  const env = { DATABASE_PATH: join(root, "data/app.sqlite") };
  const result = await run(root, ["db", "migrate", "status"], env);
  expect(result.code).not.toBe(0);
  expect(JSON.stringify(result.json.error)).toContain("RELKIT_FILE_KIND");
}, 60_000);

test("each subcommand says what the database records after a failure", async () => {
  const run = {
    dialect: "postgres",
    finished: ["b"],
    outsideTransaction: false,
    written: async () => ["Migration1_x"],
  };
  const executed = (names: readonly string[]) => ({ status: async () => ({ executed: names }) });
  const words = async (more: Partial<Parameters<typeof stoppedRun>[0]>) =>
    (
      await stoppedRun(
        { ...run, action: "up", migrations: executed(["a", "b"]), ...more },
        new Error("no luck"),
      )
    ).message;

  expect(await words({})).toBe("The run failed after these migrations were applied: b.");
  expect(await words({ action: "down", migrations: executed(["a"]) })).toBe(
    "The run failed after these migrations were reverted: b.",
  );
  // The transaction of the run took them back, or another run applied others meanwhile.
  expect(await words({ migrations: executed(["a", "c"]) })).toBe("No migration was applied.");
  expect(await words({ dialect: "mysql" })).toContain("may stay applied");
  for (const dialect of ["postgres", "sqlite"])
    expect(await words({ dialect, outsideTransaction: true })).toContain("outside a transaction");
  expect(await words({ dialect: "mongo", outsideTransaction: true })).toContain("MongoDB");
  expect(await words({ action: "create" })).toContain("after it wrote the migration Migration1_x");
  expect(
    await words({ migrations: { status: () => Promise.reject(new Error("gone")) } }),
  ).toContain("relkit db migrate status");
});
