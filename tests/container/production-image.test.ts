/**
 * The image built from the `relkit docker` files refuses to keep local durable jobs on its own
 * disk, and starts when a mounted volume opts in. The image properties every app has (non-root,
 * read-only root, `/healthz`, HEALTHCHECK, SIGTERM) are proven in image-api.test.ts.
 */
import { afterEach, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { createImageApp } from "./image-app.fixture.ts";
import { containerLogs, docker, freePort, waitForStatus } from "./docker.fixture.ts";

const roots: string[] = [];
const images: string[] = [];
const containers: string[] = [];

afterEach(async () => {
  for (const name of containers.splice(0)) await docker(["rm", "--force", name]);
  for (const image of images.splice(0)) await docker(["image", "rm", "--force", image]);
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

test("the image refuses local durable jobs unless a mounted volume opts in", async () => {
  const root = await createImageApp("bun", roots, {
    packages: ["@relkit/local"],
    overlay: join(process.cwd(), "packages/cli/tests/server-runtime/production-app"),
    config: `import { defineApp, defineEnv } from "relkit/config";
import { localJob } from "@relkit/local";

export default defineApp({
  id: "production-closure",
  env: defineEnv({}),
  jobs: { default: localJob() },
  defaults: { jobs: "default" },
});
`,
  });
  const image = `relkit-production-image-test:local-${process.pid}-${Date.now()}`;
  images.push(image);
  expect(await docker(["build", "--quiet", "--tag", image, root])).toBe(0);
  const port = freePort();
  const base = `http://127.0.0.1:${port}`;
  const refused = container(image);
  expect(
    await docker(["run", "--detach", "--name", refused, "-p", `127.0.0.1:${port}:3000`, image]),
  ).toBe(0);
  const live = await waitForStatus(`${base}/_relkit/v1/health/live`, 200);
  expect(live, await containerLogs(refused)).toBe(true);
  await Bun.sleep(1_000);
  expect((await fetch(`${base}/healthz`)).status).toBe(503);
  expect(await containerLogs(refused)).toContain("RELKIT_LOCAL_DURABLE_STATE_IN_CONTAINER");
  await docker(["rm", "--force", refused]);

  const allowed = container(image);
  const volume = `${allowed}-state`;
  expect(
    await docker([
      "run",
      "--detach",
      "--name",
      allowed,
      "--env",
      "RELKIT_ALLOW_LOCAL_DURABLE_STATE=1",
      "--volume",
      `${volume}:/app/.relkit/state`,
      "-p",
      `127.0.0.1:${port}:3000`,
      image,
    ]),
  ).toBe(0);
  try {
    expect(await waitForStatus(`${base}/healthz`, 200)).toBe(true);
  } finally {
    await docker(["rm", "--force", allowed]);
    await docker(["volume", "rm", "--force", volume]);
  }
}, 600_000);

/**
 * Names a container owned by this test file.
 * @param image - Image tag.
 * @returns A unique container name, removed after the test.
 */
function container(image: string): string {
  const name = `${image.replace(/[:]/g, "-")}-${containers.length}`;
  containers.push(name);
  return name;
}
