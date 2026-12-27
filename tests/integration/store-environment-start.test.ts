/**
 * A built server and `relkit dev` both stop on a missing store variable: the server stays not ready
 * and names the variables, `relkit dev` also names `relkit docker` and `docker compose up -d`, and
 * neither creates local state in place of the store.
 */
import { afterEach, expect, test } from "bun:test";
import { access, mkdir, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildProject } from "../../packages/cli/src/commands/build.ts";
import { freePort } from "../../scripts/node-creation-process.ts";
import { copyProject, roots } from "../container/lifecycle.fixture.ts";

const repository = join(import.meta.dir, "../..");

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

/**
 * Copies the minimal application with a Postgres `database` entry running one job and a Redis
 * `cache` entry serving one cache.
 * @returns The project root.
 */
async function storesProject(): Promise<string> {
  const root = await copyProject();
  for (const name of ["postgres", "redis"])
    await symlink(
      join(repository, "integrations/packages", name),
      join(root, "node_modules/@relkit", name),
    );
  const files: Record<string, string> = {
    "relkit.config.ts": `import { defineApp, defineEnv } from "relkit";
import { postgres } from "@relkit/postgres";
import { redis } from "@relkit/redis";

export default defineApp({
  id: "stores-app",
  env: defineEnv({}),
  database: { default: postgres() },
  cache: { default: redis() },
});
`,
    "src/hello/cache/greetings.cache.ts": `import { defineCache } from "relkit/cache";
import { s as z } from "relkit/schema";

export default defineCache({ id: "hello.greetings", key: z.string(), value: z.string() });
`,
    "src/hello/tasks/export.task.ts": `import { defineTask } from "relkit/tasks";
import { s as z } from "relkit/schema";

export default defineTask({ id: "hello.export", version: "1", input: z.object({}), output: z.object({}), handler: async () => ({}) });
`,
    "src/hello/jobs/export.job.ts": `import { defineJob } from "relkit/jobs";
import exportTask from "../tasks/export.task.js";

export default defineJob({ name: "exportHello", id: "hello.export", task: exportTask });
`,
  };
  for (const [path, source] of Object.entries(files)) {
    await mkdir(join(root, path, ".."), { recursive: true });
    await writeFile(join(root, path), source);
  }
  return root;
}

/**
 * Runs a command for at most a while and collects its output.
 * @param command - Arguments. @param cwd - Directory. @param env - Extra variables.
 * @param probe - Called with the port once the command had time to start.
 * @param waitMs - How long the command may run before it is stopped.
 * @returns Output, exit code (undefined when it was still running) and the probe result.
 */
async function run(
  command: readonly string[],
  cwd: string,
  env: Record<string, string>,
  probe?: (port: number) => Promise<number>,
  waitMs = 20_000,
) {
  const port = await freePort();
  const child = Bun.spawn([...command], {
    cwd,
    env: { PATH: process.env.PATH!, HOME: process.env.HOME!, PORT: String(port), ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const exited = await Promise.race([child.exited, Bun.sleep(waitMs).then(() => undefined)]);
  const status = probe === undefined ? undefined : await probe(port).catch(() => -1);
  if (exited === undefined) child.kill();
  await child.exited;
  const output =
    (await new Response(child.stdout).text()) + (await new Response(child.stderr).text());
  return { output, exitCode: exited, status };
}

/**
 * Lists the local state of a project, without the record of names that `relkit check` keeps.
 * @param root - Project root.
 * @returns Names in `.relkit/state`; none when the folder does not exist.
 */
async function localState(root: string): Promise<readonly string[]> {
  const names = await readdir(join(root, ".relkit/state")).catch(() => []);
  return names.filter((name) => name !== "identities.json");
}

test("a built server stays not ready and names the variables, without the commands", async () => {
  const root = await storesProject();
  expect((await buildProject({ projectRoot: root })).ok).toBe(true);
  const health = async (port: number) => (await fetch(`http://127.0.0.1:${port}/healthz`)).status;
  const result = await run(
    [process.execPath, "server/start.js"],
    join(root, ".relkit/build"),
    { NODE_ENV: "development", RELKIT_POSTGRES_URL: "postgres://u:p@127.0.0.1:1/app" },
    health,
    6_000,
  );
  expect(result.exitCode).toBeUndefined();
  expect(result.status).toBe(503);
  expect(result.output).toContain("RELKIT_PROVIDER_ENV_MISSING");
  expect(result.output).toMatch(/cache\.default\s+needs REDIS_URL/u);
  expect(result.output).toMatch(/database\.default\s+needs DATABASE_URL/u);
  expect(result.output).not.toContain("docker compose up -d");
  expect(result.output).not.toContain("u:p@");
  expect(await localState(root)).toEqual([]);
  await expect(access(join(root, ".relkit/build/.relkit/state"))).rejects.toThrow();
}, 120_000);

test("relkit dev stops, names the variables and the two commands, and creates no local state", async () => {
  const root = await storesProject();
  const result = await run(
    [process.execPath, join(repository, "packages/cli/src/bin.ts"), "dev", "--project-root", root],
    root,
    { REDIS_URL: "" },
  );
  expect(result.exitCode).toBe(1);
  expect(result.output).toContain("RELKIT_PROVIDER_ENV_MISSING");
  expect(result.output).toContain("needs REDIS_URL");
  expect(result.output).toContain("needs DATABASE_URL");
  expect(result.output).toContain("Run `relkit docker`, then `docker compose up -d`.");
  expect(await localState(root)).toEqual([]);
}, 120_000);
