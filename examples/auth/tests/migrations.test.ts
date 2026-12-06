/** Adopts a database the Drizzle migrations created: its rows and Drizzle log stay, nothing is applied twice, and Better Auth's dates in seconds become milliseconds. */
import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const cli = resolve(import.meta.dir, "../../../packages/cli/dist/bin.js");
const migrations = resolve(import.meta.dir, "../src/services/database/migrations");

/**
 * Runs `relkit db migrate <args>` in the example with a database path.
 * @param path - The value of DATABASE_PATH.
 * @param args - The subcommand and its flags.
 * @returns The exit code and the parsed JSON result.
 */
async function migrate(path: string, ...args: string[]) {
  const child = Bun.spawn([process.execPath, cli, "db", "migrate", ...args, "--json"], {
    cwd: resolve(import.meta.dir, ".."),
    env: { ...process.env, DATABASE_PATH: path },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [code, stdout] = await Promise.all([child.exited, new Response(child.stdout).text()]);
  return { code, result: JSON.parse(stdout) as Record<string, unknown> };
}

test("adopts a Drizzle-created auth database and keeps its rows usable", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-auth-adoption-"));
  const path = join(root, "auth.sqlite");
  try {
    const sqlite = new Database(path);
    try {
      for (const folder of ["20260831094750_auth", "20261115012559_drop_account_issuer"]) {
        const sql = await readFile(join(migrations, folder, "migration.sql"), "utf8");
        for (const statement of sql.split("--> statement-breakpoint")) sqlite.run(statement);
      }
      sqlite.run("create table __drizzle_migrations (id integer primary key, hash text not null)");
      sqlite.run(
        "insert into __drizzle_migrations (hash) values ('auth'), ('drop_account_issuer')",
      );
      // Drizzle's `integer({ mode: "timestamp" })` wrote seconds.
      sqlite.run(
        "insert into user values ('u1', 'Old', 'old@example.com', 1, null, 1796460622, 1796460622)",
      );
      sqlite.run(
        "insert into session (id, expiresAt, token, userId, createdAt, updatedAt) values ('s1', 1797151822, 't1', 'u1', 1796547022, 1796547022)",
      );
    } finally {
      sqlite.close();
    }
    expect((await migrate(path, "create", "--initial")).result).toMatchObject({ recorded: true });
    expect((await migrate(path, "up")).result).toMatchObject({
      applied: [expect.stringMatching(/_drizzle_timestamps$/)],
    });
    expect((await migrate(path, "up")).result).toMatchObject({ applied: [] });
    expect((await migrate(path, "status", "--check")).code).toBe(0);
    const after = new Database(path);
    try {
      expect(after.query("select id, createdAt from user").all()).toEqual([
        { id: "u1", createdAt: 1796460622000 },
      ]);
      expect(after.query("select id, expiresAt from session").all()).toEqual([
        { id: "s1", expiresAt: 1797151822000 },
      ]);
      expect(after.query("select hash from __drizzle_migrations order by id").all()).toEqual([
        { hash: "auth" },
        { hash: "drop_account_issuer" },
      ]);
    } finally {
      after.close();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 60_000);

test("a new database applies both migrations and has nothing to convert", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-auth-new-"));
  try {
    const { result } = await migrate(join(root, "auth.sqlite"), "up");
    expect(result.applied).toEqual([
      expect.stringMatching(/_auth$/),
      expect.stringMatching(/_drizzle_timestamps$/),
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 60_000);
