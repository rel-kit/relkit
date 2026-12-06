/** Starts the built server against SQLite files: not ready with RELKIT_DB_MIGRATION_PENDING while its migration is pending, ready after `relkit db migrate up`, ready with one RELKIT_DB_MIGRATION_UNKNOWN warning on a database a migration ahead, and nothing applied at startup. */
import { beforeAll, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const app = resolve(import.meta.dir, "..");
const cli = resolve(app, "../../packages/cli/dist/bin.js");

beforeAll(() => {
  const built = Bun.spawnSync([process.execPath, cli, "build"], {
    cwd: app,
    stdout: "pipe",
    stderr: "pipe",
  });
  if (built.exitCode !== 0) throw new Error(`relkit build failed: ${built.stderr.toString()}`);
}, 180_000);

/**
 * Starts the built server, waits for its health answer and stops it.
 * @param path - The SQLite file.
 * @param port - The port.
 * @returns The health status and the server's log lines.
 */
async function start(path: string, port: number) {
  const server = Bun.spawn([process.execPath, ".relkit/build/server/index.js"], {
    cwd: app,
    env: { ...process.env, DATABASE_PATH: path, PORT: String(port), RELKIT_DEV_LOGS: "1" },
    stdout: "pipe",
    stderr: "pipe",
  });
  try {
    let status = 0;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      await Bun.sleep(100);
      const response = await fetch(`http://127.0.0.1:${port}/healthz`).catch(() => undefined);
      if (response === undefined) continue;
      status = response.status;
      if (status === 200 || attempt > 30) break;
    }
    return { status, server };
  } finally {
    server.kill();
    await server.exited;
  }
}

/** The server's output. */
const output = async (server: Bun.Subprocess<"ignore", "pipe", "pipe">) =>
  (await new Response(server.stdout).text()) + (await new Response(server.stderr).text());

test("a pending migration keeps the built server not ready and nothing is applied", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-readiness-"));
  const path = join(root, "app.sqlite");
  try {
    const pending = await start(path, 34871);
    expect(pending.status).toBe(503);
    const logs = await output(pending.server);
    expect(logs).toContain("RELKIT_DB_MIGRATION_PENDING");
    const sqlite = new Database(path);
    try {
      const tables = sqlite.query("select name from sqlite_master where type = 'table'").all();
      expect(tables).not.toContainEqual({ name: "users" });
    } finally {
      sqlite.close();
    }
    const up = Bun.spawnSync([process.execPath, cli, "db", "migrate", "up"], {
      cwd: app,
      env: { ...process.env, DATABASE_PATH: path },
    });
    expect(up.exitCode).toBe(0);
    expect((await start(path, 34872)).status).toBe(200);
    // A migration the build does not know: ready, with one warning.
    const ahead = new Database(path);
    try {
      ahead.run("insert into mikro_orm_migrations (name) values ('Migration29990101000000_later')");
    } finally {
      ahead.close();
    }
    const unknown = await start(path, 34873);
    expect(unknown.status).toBe(200);
    const lines = (await output(unknown.server))
      .split("\n")
      .filter((line) => line.includes("RELKIT_DB_MIGRATION_UNKNOWN"));
    expect(lines).toHaveLength(1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 120_000);

test("a database that cannot be opened keeps the built server not ready", async () => {
  const failed = await start("/nonexistent-relkit-folder/app.sqlite", 34874);
  expect(failed.status).toBe(503);
}, 60_000);
