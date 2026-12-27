/**
 * The scaffolding end to end, with no edit of the configuration between the steps: `relkit add`
 * cache, bucket, job, event and database on the minimal template, then `relkit docker`,
 * `docker compose up -d --wait`, `relkit check`, `relkit dev` until it is ready, and `relkit build`.
 * The services publish on free loopback ports, as the creation checks start them, and are removed
 * with their volumes afterwards.
 */
import { expect } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildProject } from "../../packages/cli/src/commands/build.ts";
import { checkProject } from "../../packages/cli/src/commands/check.ts";
import { runCli } from "../../packages/cli/src/main.js";
import { startCompose } from "../../scripts/dev-readiness/compose-services.ts";
import { freePort } from "../../scripts/node-creation-process.ts";
import {
  add,
  addTest as test,
  linkDependencies,
  project,
  registerAddCleanup,
} from "./add-acceptance-fixture.js";

registerAddCleanup();

const repository = join(import.meta.dir, "../..");

/**
 * Runs `relkit dev` until `/healthz` answers 200, then stops it.
 * @param root - Project root.
 * @returns The last status and the command's output.
 */
async function devUntilReady(root: string): Promise<{ status: number; output: string }> {
  const port = await freePort();
  // `bun test` sets NODE_ENV=test, which skips `.env.local`; `relkit dev` runs in development.
  const child = Bun.spawn(
    [process.execPath, join(repository, "packages/cli/src/bin.ts"), "dev", "--port", String(port)],
    {
      cwd: root,
      env: { PATH: process.env.PATH!, HOME: process.env.HOME!, NODE_ENV: "development" },
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  let status = 0;
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline && child.exitCode === null) {
    status = await fetch(`http://127.0.0.1:${port}/healthz`)
      .then((response) => response.status)
      .catch(() => 0);
    if (status === 200) break;
    await Bun.sleep(500);
  }
  child.kill("SIGINT");
  await child.exited;
  const output =
    (await new Response(child.stdout).text()) + (await new Response(child.stderr).text());
  return { status, output };
}

test("add, relkit docker, compose up, check, dev and build need no configuration edit", async () => {
  const root = await project("minimal");
  for (const args of [
    ["cache", "Lookup", "--service", "hello"],
    ["bucket", "Uploads", "--service", "hello"],
    ["task", "Export Orders", "--service", "hello"],
    ["job", "Export Orders", "--service", "hello", "--target", "hello.export-orders"],
    ["event", "Updated", "--service", "hello"],
    ["database", "--driver", "postgres", "--no-install"],
  ])
    await add(root, args);
  const config = await readFile(join(root, "relkit.config.ts"), "utf8");
  expect(config).toMatch(/cache: \{ "?default"?: redis\(\) \}/u);
  expect(config).toMatch(/storage: \{ "?default"?: s3\(\) \}/u);
  expect(config).toMatch(/database: \{ "?default"?: postgres\(\) \}/u);

  await linkDependencies(root);
  await writeFile(join(root, "bun.lock"), "{}\n");
  const lines: string[] = [];
  const docker = await runCli(["--json", "docker", "--project-root", root], {
    cwd: root,
    installSignalHandlers: false,
    io: { stdout: (line) => lines.push(line), stderr: (line) => lines.push(line) },
  });
  expect(docker, lines.join("\n")).toBe(0);
  const compose = await readFile(join(root, "compose.yaml"), "utf8");
  for (const service of ["  db:", "  redis:", "  s3:"]) expect(compose).toContain(service);

  const stop = await startCompose(root);
  try {
    expect(
      (await checkProject({ projectRoot: root })).diagnostics.filter(
        (item) => item.severity === "error",
      ),
    ).toEqual([]);
    const dev = await devUntilReady(root);
    expect(dev.status, dev.output).toBe(200);
    expect(dev.output).not.toContain("RELKIT_PROVIDER_ENV");
    const built = await buildProject({ projectRoot: root });
    expect(built.ok, JSON.stringify(built.diagnostics)).toBe(true);
  } finally {
    await stop();
  }
  expect(await readFile(join(root, "relkit.config.ts"), "utf8")).toBe(config);
}, 600_000);
