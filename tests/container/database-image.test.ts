/**
 * Builds the images of two generated `api` apps with a `relkit/database` service, once per package
 * manager (Bun, and Node with npm). On Postgres: a container started while the service's migration is
 * pending stays not ready and names `RELKIT_DB_MIGRATION_PENDING`; the migrate entry run from the
 * runtime image applies it once; a new container is then ready; and `relkit db migrate up` from the
 * build stage migrates a fresh database. On SQLite: the container applies its migration on start, to a
 * file on a mounted volume, and turns ready.
 */
import { afterEach, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { createImageApp, IMAGE_MANAGERS, type ImageManager } from "./image-app.fixture.ts";
import { composeUp, expectReady, startApp } from "./image-services.fixture.ts";
import { containerLogs, docker, dockerOutput, freePort, waitForStatus } from "./docker.fixture.ts";

const roots: string[] = [];
const images: string[] = [];
const containers: string[] = [];
const volumes: string[] = [];
const cleanups: (() => Promise<void>)[] = [];
const managers = (process.env.RELKIT_IMAGE_MANAGERS ?? "bun,npm").split(",") as ImageManager[];
const fixtures = join(import.meta.dir, "fixtures");

// Removing containers, Compose projects and images can take longer than bun's 5 s hook limit.
afterEach(async () => {
  for (const name of containers.splice(0)) await docker(["rm", "--force", name]);
  for (const cleanup of cleanups.splice(0)) await cleanup();
  for (const volume of volumes.splice(0)) await docker(["volume", "rm", "--force", volume]);
  for (const image of images.splice(0)) await docker(["image", "rm", "--force", image]);
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
}, 120_000);

/**
 * Builds one stage of the app's Dockerfile.
 * @param tag - Image tag; removed after the test.
 * @param root - Build context.
 * @param target - A stage name, or the runtime image when left out.
 */
async function build(tag: string, root: string, target?: string) {
  images.push(tag);
  const args = [
    "build",
    "--quiet",
    "--tag",
    tag,
    ...(target === undefined ? [] : ["--target", target]),
    root,
  ];
  const child = Bun.spawn(["docker", ...args], { stdout: "pipe", stderr: "pipe" });
  const [, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  expect(code, err).toBe(0);
}

/**
 * Runs a one-off command in an image and returns its exit code and last JSON line.
 * @param args - `docker run` arguments after `--rm`.
 * @returns Exit code and the parsed result.
 */
async function once(args: readonly string[]) {
  const child = Bun.spawn(["docker", "run", "--rm", ...args], { stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  const last = out.trim().split("\n").at(-1) ?? "";
  let json: Record<string, any> = {};
  try {
    json = JSON.parse(last);
  } catch {
    json = { raw: out + err };
  }
  return { code, json };
}

for (const manager of managers) {
  const runtime = IMAGE_MANAGERS[manager];

  test(`${runtime} image from ${manager}: Postgres migration before deploy`, async () => {
    const root = await createImageApp(manager, roots, {
      packages: ["@relkit/postgres"],
      overlay: join(fixtures, "image-database-postgres"),
    });
    const tag = `relkit-db-image:${manager}-${process.pid}-${Date.now()}`;
    await build(tag, root);
    const services = await composeUp(root);
    cleanups.push(services.down);
    const name = (suffix: string) => {
      const value = `${tag.replace(/[:]/g, "-")}-${suffix}`;
      containers.push(value);
      return value;
    };
    // Pending: alive, never ready, and the code names what to run.
    const pending = await startApp(tag, name("pending"), { services });
    expect(
      await waitForStatus(`http://127.0.0.1:${pending.port}/_relkit/v1/health/live`, 200),
    ).toBe(true);
    await Bun.sleep(3_000);
    expect((await fetch(`http://127.0.0.1:${pending.port}/healthz`)).status).toBe(503);
    expect(await containerLogs(pending.name)).toContain("RELKIT_DB_MIGRATION_PENDING");
    // The migrate entry from the runtime image, twice: the second applies nothing.
    const env = Object.entries(services.env).flatMap(([key, value]) => [
      "--env",
      `${key}=${value}`,
    ]);
    const migrate = [
      "--network",
      services.network,
      "--read-only",
      ...env,
      tag,
      runtime,
      "server/migrate.js",
    ];
    const first = await once(migrate);
    expect(first).toMatchObject({
      code: 0,
      json: {
        ok: true,
        databases: [{ database: "store", applied: [expect.stringMatching(/_notes$/)] }],
      },
    });
    expect((await once(migrate)).json.databases[0].applied).toEqual([]);
    await expectReady(await startApp(tag, name("ready"), { services }));
    // The build stage has the CLI: `relkit db migrate up` on a fresh database.
    const compose = (
      await dockerOutput([
        "ps",
        "--filter",
        `network=${services.network}`,
        "--format",
        "{{.Names}}",
      ])
    )
      .split("\n")
      .find((item) => /-db-\d+$/u.test(item));
    expect(compose).toBeDefined();
    const user = new URL(services.env.DATABASE_URL!).username || "postgres";
    expect(
      await docker([
        "exec",
        compose!,
        "psql",
        "-U",
        user,
        "-d",
        "postgres",
        "-c",
        "create database fresh",
      ]),
    ).toBe(0);
    const tools = `${tag}-tools`;
    await build(tools, root, "build");
    const fresh = Object.fromEntries(
      Object.entries(services.env).map(([key, value]) => [
        key,
        key === "DATABASE_URL" ? value.replace(/\/[^/?]+(\?|$)/u, "/fresh$1") : value,
      ]),
    );
    const up = await once([
      "--network",
      services.network,
      ...Object.entries(fresh).flatMap(([key, value]) => ["--env", `${key}=${value}`]),
      tools,
      "./node_modules/.bin/relkit",
      "db",
      "migrate",
      "up",
      "--json",
    ]);
    expect(up).toMatchObject({
      code: 0,
      json: { ok: true, applied: [expect.stringMatching(/_notes$/)] },
    });
  }, 1_200_000);

  test(`${runtime} image from ${manager}: SQLite migrates on start to a mounted volume`, async () => {
    const root = await createImageApp(manager, roots, {
      overlay: join(fixtures, "image-database-sqlite"),
    });
    const tag = `relkit-db-sqlite:${manager}-${process.pid}-${Date.now()}`;
    await build(tag, root);
    const volume = `relkit-db-sqlite-${process.pid}-${Date.now()}`;
    volumes.push(volume);
    // The image's user owns the volume, as a host would arrange.
    expect(
      await docker([
        "run",
        "--rm",
        "--user",
        "root",
        "-v",
        `${volume}:/data`,
        tag,
        "chmod",
        "777",
        "/data",
      ]),
    ).toBe(0);
    const name = `${tag.replace(/[:]/g, "-")}-start`;
    containers.push(name);
    const port = freePort();
    expect(
      await docker([
        "run",
        "--detach",
        "--read-only",
        "--tmpfs",
        "/tmp",
        "--name",
        name,
        "-v",
        `${volume}:/data`,
        "--env",
        "DATABASE_PATH=/data/app.sqlite",
        "-p",
        `127.0.0.1:${port}:3000`,
        tag,
      ]),
    ).toBe(0);
    expect(
      await waitForStatus(`http://127.0.0.1:${port}/healthz`, 200),
      await containerLogs(name),
    ).toBe(true);
    expect(await containerLogs(name)).toContain("db migrate up");
  }, 1_200_000);
}
