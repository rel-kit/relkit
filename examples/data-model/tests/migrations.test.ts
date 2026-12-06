/** Runs the service's migrations with `relkit db migrate` on an owned SQLite file: in-memory targets are refused, and a second run applies nothing and keeps the rows. */
import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtemp, rm } from "node:fs/promises";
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
