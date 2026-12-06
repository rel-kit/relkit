/** Runs the service's migrations with `relkit db migrate` on an owned SQLite file: in-memory targets are refused, and a second run applies nothing and keeps the rows. */
import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const cli = resolve(import.meta.dir, "../../../packages/cli/dist/bin.js");

/**
 * Runs `relkit db migrate <args>` in the example with a database path.
 * @param path - The value of DATABASE_PATH.
 * @param args - The subcommand and its flags.
 * @returns The exit code and the JSON result.
 */
async function migrate(path: string, ...args: string[]) {
  const child = Bun.spawn([process.execPath, cli, "db", "migrate", ...args, "--json"], {
    cwd: resolve(import.meta.dir, ".."),
    env: { ...process.env, DATABASE_PATH: path },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [code, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { code, stdout, stderr };
}

test("rejects an in-memory migration target", async () => {
  const { code, stdout, stderr } = await migrate(":memory:", "up");
  expect(code).toBe(2);
  expect(stdout + stderr).toContain("Set DATABASE_PATH to the persistent SQLite file");
}, 30_000);

test("applies the initial migration once and keeps rows on a second run", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-database-migrations-"));
  const path = join(root, "test.sqlite");
  try {
    for (let run = 0; run < 2; run++) {
      const { code, stdout, stderr } = await migrate(path, "up");
      if (code !== 0) throw new Error(`Migration failed: ${stdout}\n${stderr}`);
      const result = JSON.parse(stdout) as { applied: string[] };
      expect(result.applied).toEqual(run === 0 ? [expect.stringMatching(/_initial$/)] : []);
      const sqlite = new Database(path);
      try {
        if (run === 0) {
          sqlite.run("insert into users (email) values ('one@example.com')");
          sqlite.run(
            "insert into memberships (organizationId, userId, role) values ('org', 1, 'owner')",
          );
        }
        expect(sqlite.query("select email, active from users").all()).toEqual([
          { email: "one@example.com", active: 1 },
        ]);
        expect(sqlite.query("select role from memberships").all()).toEqual([{ role: "owner" }]);
      } finally {
        sqlite.close();
      }
    }
    const status = await migrate(path, "status", "--check");
    expect(status.code).toBe(0);
    expect(JSON.parse(status.stdout)).toMatchObject({ pending: [], unknown: [], drift: false });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 60_000);

test("adopts a database created by the old Drizzle migration without applying anything twice", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-database-adoption-"));
  const path = join(root, "drizzle.sqlite");
  try {
    const sql = await readFile(
      resolve(
        import.meta.dir,
        "../src/services/database/migrations/20260831090701_initial/migration.sql",
      ),
      "utf8",
    );
    const sqlite = new Database(path);
    try {
      for (const statement of sql.split("--> statement-breakpoint")) sqlite.run(statement);
      sqlite.run(
        "create table __drizzle_migrations (id integer primary key, hash text not null, created_at numeric)",
      );
      sqlite.run(
        "insert into __drizzle_migrations (hash, created_at) values ('drizzle-initial', 1)",
      );
      sqlite.run("insert into users (email) values ('kept@example.com')");
    } finally {
      sqlite.close();
    }
    const adopted = await migrate(path, "create", "--initial");
    expect(adopted.code).toBe(0);
    expect(JSON.parse(adopted.stdout)).toMatchObject({ existing: true, recorded: true });
    const up = await migrate(path, "up");
    expect(JSON.parse(up.stdout)).toMatchObject({ applied: [] });
    expect((await migrate(path, "status", "--check")).code).toBe(0);
    const again = await migrate(path, "create", "--initial");
    expect(again.code).toBe(1);
    expect(again.stdout).toContain("already records applied migrations");
    const after = new Database(path);
    try {
      expect(after.query("select email from users").all()).toEqual([{ email: "kept@example.com" }]);
      expect(after.query("select hash from __drizzle_migrations").all()).toEqual([
        { hash: "drizzle-initial" },
      ]);
    } finally {
      after.close();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 60_000);
