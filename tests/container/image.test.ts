/**
 * Builds the image of a generated `api` app with one job, one durable event function and one
 * schedule on a Postgres `database` entry, from the files `relkit docker` writes, once per package
 * manager: Bun with `bun.lock` and Node with npm by default, pnpm when `RELKIT_IMAGE_MANAGERS` names
 * it (release readiness). Each image builds without the project's `.env` and runs as a non-root
 * user on a read-only root through the build's start entry. Without store variables it stays not
 * ready and names `RELKIT_PROVIDER_ENV_MISSING`. With the services of the generated `compose.yaml`
 * it turns ready, runs the job, the event function and each schedule occurrence once, drains on
 * SIGTERM, and does the same as two containers on one database. A rebuild after a source edit
 * reuses its install layers. Times are printed.
 */
import { afterEach, expect, test } from "bun:test";
import { appendFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createImageApp, IMAGE_MANAGERS, type ImageManager } from "./image-app.fixture.ts";
import {
  type AppContainer,
  composeUp,
  expectReady,
  expectStartRefused,
  expectWorkOnce,
  type ImageServices,
  startApp,
} from "./image-services.fixture.ts";
import { containerLogs, docker, dockerOutput, waitForStatus } from "./docker.fixture.ts";

const roots: string[] = [];
const images: string[] = [];
const containers: string[] = [];
const cleanups: (() => Promise<void>)[] = [];
const managers = (process.env.RELKIT_IMAGE_MANAGERS ?? "bun,npm").split(",") as ImageManager[];
const overlay = join(import.meta.dir, "fixtures/image-work");

// Removing containers, Compose projects and images can take longer than bun's 5 s hook limit.
afterEach(async () => {
  for (const name of containers.splice(0)) await docker(["rm", "--force", name]);
  for (const cleanup of cleanups.splice(0)) await cleanup();
  for (const image of images.splice(0)) await docker(["image", "rm", "--force", image]);
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
}, 120_000);

for (const manager of managers) {
  const runtime = IMAGE_MANAGERS[manager];
  test(`${runtime} image from ${manager} keeps its job, event and schedule on Postgres`, async () => {
    const started = performance.now();
    const root = await createImageApp(manager, roots, { packages: ["@relkit/postgres"], overlay });
    await writeFile(join(root, ".env"), "RELKIT_SYNTHETIC_SECRET=container-secret\n");
    const image = `relkit-image-test:${manager}-${process.pid}-${Date.now()}`;
    images.push(image);
    const built = await timed(() => build(image, root));
    expect(built.value.code, built.value.output).toBe(0);
    expect(await dockerOutput(["image", "inspect", "--format", "{{.Config.User}}", image])).toBe(
      runtime,
    );
    expect(
      await dockerOutput(["image", "inspect", "--format", "{{json .Config.Cmd}}", image]),
    ).toContain("server/start.js");
    const run = (suffix: string, services?: ImageServices, env?: Record<string, string>) => {
      const name = `${image.replace(/[:]/g, "-")}-${suffix}`;
      containers.push(name);
      return startApp(image, name, { services, env });
    };

    await expectStartRefused(await run("refused"));

    const services = await composeUp(root);
    cleanups.push(services.down);
    const ready = await timed(async () => {
      // A slow provider shows /healthz failing until readiness, while liveness already answers.
      const app = await run("first", services, { RELKIT_PROVIDER_READY_DELAY_MS: "4000" });
      expect(await waitForStatus(`http://127.0.0.1:${app.port}/_relkit/v1/health/live`, 200)).toBe(
        true,
      );
      const pending = await fetch(`http://127.0.0.1:${app.port}/healthz`);
      expect(pending.status).toBe(503);
      expect(await pending.json()).toEqual({ status: "not-ready", live: true, ready: false });
      await expectReady(app);
      return app;
    });
    const first = ready.value;
    await expectImageProperties(first.name, runtime);
    await expectWorkOnce([first], [first]);
    expect(await waitForHealthy(first.name)).toBe(true);
    const stopped = await stop(first);

    const pair = [await run("second", services), await run("third", services)];
    for (const app of pair) await expectReady(app);
    await expectWorkOnce(pair, [first, ...pair]);
    for (const app of pair) await stop(app);

    // A source edit reuses the install layers of both stages.
    await appendFile(join(root, "src/platform/env.ts"), "\n// edited\n");
    const rebuilt = await timed(() => build(image, root));
    expect(rebuilt.value.code, rebuilt.value.output).toBe(0);
    const installs = installSteps(rebuilt.value.output);
    expect(installs.length, rebuilt.value.output).toBe(2);
    for (const step of installs) expect(rebuilt.value.output, step).toContain(`${step} CACHED`);
    console.log(
      `image ${manager}/${runtime}: build ${built.seconds.toFixed(0)} s, rebuild after a source edit ${rebuilt.seconds.toFixed(0)} s, ready ${ready.seconds.toFixed(1)} s, stop ${stopped.toFixed(1)} s, whole test ${((performance.now() - started) / 1000).toFixed(0)} s`,
    );
  }, 900_000);
}

/**
 * Checks the running container's user, secrets, manifest and runtime.
 * @param name - Running container.
 * @param runtime - Runtime the image was built for.
 */
async function expectImageProperties(name: string, runtime: string): Promise<void> {
  expect(await dockerOutput(["exec", name, "id", "-u"])).not.toBe("0");
  expect(await docker(["exec", name, "grep", "-rq", "container-secret", "/app"])).toBe(1);
  const manifest = JSON.parse(await dockerOutput(["exec", name, "cat", "/app/manifest.json"]));
  expect(manifest.runtime).toBe(runtime === "node" ? "node" : undefined);
  if (runtime !== "node") return;
  expect(await dockerOutput(["exec", name, "node", "--version"])).toBe("v24.22.0");
  expect(await dockerOutput(["exec", name, "head", "-c", "7", "/app/server/index.js"])).not.toBe(
    "// @bun",
  );
}

/**
 * Stops a container with SIGTERM and proves it drained and exited by itself.
 * @param app - Running container.
 * @returns Seconds the stop took.
 */
async function stop(app: AppContainer): Promise<number> {
  const stopped = await timed(() =>
    docker(["stop", "--signal", "SIGTERM", "--timeout", "70", app.name]),
  );
  expect(stopped.value).toBe(0);
  // A drained server exits by itself well before Docker's 70-second kill.
  expect(stopped.seconds, await containerLogs(app.name)).toBeLessThan(65);
  expect(await dockerOutput(["inspect", "--format", "{{.State.ExitCode}}", app.name])).not.toBe(
    "137",
  );
  return stopped.seconds;
}

/**
 * Builds the image with plain progress output.
 * @param image - Tag.
 * @param root - Build context.
 * @returns Exit code and the progress output.
 */
async function build(image: string, root: string) {
  const child = Bun.spawn(["docker", "build", "--progress=plain", "--tag", image, root], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { code, output: out + err };
}

/**
 * Finds the BuildKit step ids of the two install commands.
 * @param output - Plain progress output.
 * @returns Ids such as `#9`.
 */
function installSteps(output: string): string[] {
  const ids = new Set<string>();
  for (const match of output.matchAll(
    /^(#\d+) \[(?:build|dependencies) \d+\/\d+\] RUN (?:bun install|npm ci|npm install --global pnpm)/gmu,
  ))
    ids.add(match[1]!);
  return [...ids];
}

/**
 * Waits for Docker to report the container healthy through the image HEALTHCHECK.
 * @param name - Container name.
 * @returns Whether it turned healthy within 90 seconds.
 */
async function waitForHealthy(name: string): Promise<boolean> {
  for (let attempt = 0; attempt < 90; attempt += 1) {
    const status = await dockerOutput(["inspect", "--format", "{{.State.Health.Status}}", name]);
    if (status === "healthy") return true;
    await Bun.sleep(1_000);
  }
  return false;
}

/**
 * Measures one step.
 * @param step - Work to time.
 * @returns Its value and duration in seconds.
 */
async function timed<T>(step: () => Promise<T>): Promise<{ value: T; seconds: number }> {
  const start = performance.now();
  const value = await step();
  return { value, seconds: (performance.now() - start) / 1000 };
}
