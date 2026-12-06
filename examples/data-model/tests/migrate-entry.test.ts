/** Builds the example on Bun and on Node and runs the build's own entries, without the CLI: `server/migrate.js` applies the pending migration once with the JSON result of `relkit db migrate up`, and `server/start.js` applies a SQLite entry's migration before the server reports ready. */
import { expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const app = resolve(import.meta.dir, "..");
const cli = resolve(app, "../../packages/cli/dist/bin.js");
const server = join(app, ".relkit/build/server");

/**
 * Runs a command in the example and collects its output.
 * @param command - The executable and its arguments.
 * @param env - Extra environment.
 * @returns The exit code and stdout.
 */
async function exec(command: string[], env: Record<string, string> = {}) {
  const child = Bun.spawn(command, {
    cwd: app,
    env: { ...process.env, ...env },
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

for (const runtime of ["bun", "node"] as const)
  test(`the build's migrate and start entries on ${runtime}`, async () => {
    const executable = runtime === "bun" ? process.execPath : "node";
    // `bun run test` sets a Bun user agent, which hands a Node CLI over to Bun; the Node leg opts out.
    const handoff = runtime === "node" ? { RELKIT_BUN_HANDOFF: "0" } : {};
    const built = await exec([executable, cli, "build"], handoff);
    if (built.code !== 0) throw new Error(`relkit build failed: ${built.stderr}`);
    // The entries import only the build's own server module, never the CLI.
    for (const entry of ["migrate.js", "start.js"])
      expect(await readFile(join(server, entry), "utf8")).not.toContain("@relkit/cli");
    const root = await mkdtemp(join(tmpdir(), "relkit-migrate-entry-"));
    try {
      const path = join(root, "data/app.sqlite");
      const first = await exec([executable, join(server, "migrate.js")], { DATABASE_PATH: path });
      expect(first.code).toBe(0);
      expect(JSON.parse(first.stdout.trim().split("\n").at(-1)!)).toMatchObject({
        ok: true,
        command: "db migrate up",
        databases: [
          {
            database: "database",
            dialect: "sqlite",
            applied: [expect.stringMatching(/_initial$/)],
          },
        ],
      });
      const second = await exec([executable, join(server, "migrate.js")], { DATABASE_PATH: path });
      expect(JSON.parse(second.stdout.trim().split("\n").at(-1)!).databases[0].applied).toEqual([]);
      const memory = await exec([executable, join(server, "migrate.js")], {
        DATABASE_PATH: ":memory:",
      });
      expect(memory.code).toBe(2);
      // The start entry migrates a fresh SQLite file, then serves.
      const fresh = join(root, "fresh.sqlite");
      const started = Bun.spawn([executable, join(server, "start.js")], {
        cwd: app,
        env: { ...process.env, DATABASE_PATH: fresh, PORT: runtime === "bun" ? "34881" : "34882" },
        stdout: "pipe",
        stderr: "pipe",
      });
      try {
        let status = 0;
        for (let attempt = 0; attempt < 100 && status !== 200; attempt += 1) {
          await Bun.sleep(100);
          status =
            (
              await fetch(`http://127.0.0.1:${runtime === "bun" ? 34881 : 34882}/healthz`).catch(
                () => undefined,
              )
            )?.status ?? 0;
        }
        expect(status).toBe(200);
      } finally {
        started.kill();
        await started.exited;
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 240_000);
