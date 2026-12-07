/**
 * `relkit db migrate create | up | down | status` on applications of `relkit/database`: a
 * migration written from the entities, applied once on Bun and on Node, a second migration from a
 * changed entity, `down`, `status --check`, and on Postgres when `RELKIT_TEST_POSTGRES_URL` names
 * a server (a fresh database is created and dropped).
 */
import { expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { databaseApp, run, serviceSource, write } from "./database-migrate.fixture.js";

const migrations = (root: string) =>
  readdir(join(root, "src/services/store/migrations")).then((files) =>
    files.filter((file) => file.endsWith(".ts")),
  );

for (const node of [false, true])
  test(`create, up, status, down on SQLite (${node ? "Node" : "Bun"})`, async () => {
    const root = await databaseApp();
    const env = { DATABASE_PATH: join(root, "data/app.sqlite") };
    const created = await run(root, ["db", "migrate", "create", "--name", "items"], env, node);
    expect(created).toMatchObject({ code: 0, json: { ok: true, database: "store" } });
    expect(created.json.file).toMatch(/_items\.ts$/);
    expect(await migrations(root)).toEqual([created.json.file]);
    const up = await run(root, ["db", "migrate", "up"], env, node);
    expect(up.json.applied).toHaveLength(1);
    expect((await run(root, ["db", "migrate", "up"], env, node)).json.applied).toEqual([]);
    await write(
      root,
      "src/services/store/service.ts",
      serviceSource(", done: t.boolean().default(false)"),
    );
    const drifted = await run(root, ["db", "migrate", "status", "--check"], env, node);
    expect(drifted).toMatchObject({ code: 1, json: { error: { code: "RELKIT_DB_SCHEMA_DRIFT" } } });
    const second = await run(root, ["db", "migrate", "create", "--name", "done"], env, node);
    expect(second.json.file).toMatch(/_done\.ts$/);
    const pending = await run(root, ["db", "migrate", "status", "--check"], env, node);
    expect(pending).toMatchObject({
      code: 1,
      json: { error: { code: "RELKIT_DB_MIGRATION_PENDING" } },
    });
    expect((await run(root, ["db", "migrate", "up"], env, node)).json.applied).toHaveLength(1);
    expect(await run(root, ["db", "migrate", "status", "--check"], env, node)).toMatchObject({
      code: 0,
      json: { pending: [], unknown: [], drift: false },
    });
    const down = await run(root, ["db", "migrate", "down"], env, node);
    expect(down.json.reverted).toEqual([second.json.file.replace(/\.ts$/, "")]);
  }, 120_000);

const postgresUrl = process.env.RELKIT_TEST_POSTGRES_URL;
test.skipIf(postgresUrl === undefined)(
  "create and up on Postgres",
  async () => {
    const name = `relkit_migrate_${process.pid}_${Date.now()}`;
    const admin = new URL(postgresUrl!);
    const psql = (sql: string, database = admin.pathname.slice(1) || "postgres") =>
      Bun.spawnSync([
        "docker",
        "exec",
        "relkit-p4-pg",
        "psql",
        "-U",
        admin.username || "postgres",
        "-d",
        database,
        "-Atc",
        sql,
      ]);
    expect(psql(`create database ${name}`).exitCode).toBe(0);
    try {
      const root = await databaseApp("postgres");
      const url = new URL(postgresUrl!);
      url.pathname = `/${name}`;
      const env = { DATABASE_URL: url.href };
      const created = await run(root, ["db", "migrate", "create"], env);
      expect(created).toMatchObject({ code: 0, json: { dialect: "postgres" } });
      expect((await run(root, ["db", "migrate", "up"], env)).json.applied).toHaveLength(1);
      expect((await run(root, ["db", "migrate", "up"], env)).json.applied).toEqual([]);
      expect(psql("select count(*) from mikro_orm_migrations", name).stdout.toString().trim()).toBe(
        "1",
      );
      expect(psql("select count(*) from items", name).stdout.toString().trim()).toBe("0");
    } finally {
      psql(`drop database if exists ${name} with (force)`);
    }
  },
  120_000,
);
