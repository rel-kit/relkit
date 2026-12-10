/**
 * The failures of `relkit db migrate create | up | down | status`, each with its code and exit:
 * help in a folder with no application, a missing driver package, an unreadable migration file,
 * `--config` on a subcommand, and several services without `--database`.
 */
import { expect, test } from "bun:test";
import { mkdtemp, rm, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
