/**
 * Runs the image of a generated application against the services of its generated `compose.yaml`.
 * The services publish no port, so nothing clashes with services already on the host; the app
 * containers join the compose network and read the `.env.local` values `relkit docker` wrote,
 * with each loopback address replaced by its service name. Work is proven by the lines its
 * handlers print, counted across every container that ran.
 */
import { expect } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { publishedPorts } from "../../scripts/dev-readiness/compose-services.ts";
import {
  appPort,
  containerLogs,
  docker,
  PUBLISH_APP_PORT,
  waitForStatus,
} from "./docker.fixture.ts";

/** Running development services of one project. */
export interface ImageServices {
  readonly network: string;
  readonly env: Readonly<Record<string, string>>;
  readonly down: () => Promise<void>;
}

/** One running application container. */
export interface AppContainer {
  readonly name: string;
  readonly port: number;
}

/**
 * Starts the project's `compose.yaml` services and waits until each is healthy.
 * @param root - Project root holding `compose.yaml` and `.env.local`.
 * @returns The network, the variables for the app, and the command that removes the services.
 */
export async function composeUp(root: string): Promise<ImageServices> {
  const project = `relkit-image-${crypto.randomUUID().slice(0, 8)}`;
  const mappings = publishedPorts(await readFile(join(root, "compose.yaml"), "utf8"));
  const services = [...new Set(mappings.map((mapping) => mapping.service))];
  await writeFile(
    join(root, "compose.override.yaml"),
    ["services:", ...services.flatMap((name) => [`  ${name}:`, "    ports: !reset []"]), ""].join(
      "\n",
    ),
  );
  const env: Record<string, string> = {};
  for (const line of (await readFile(join(root, ".env.local"), "utf8")).split("\n")) {
    const match = /^([A-Z][A-Z0-9_]*)=(.*)$/u.exec(line);
    if (match === null) continue;
    let value = match[2]!;
    for (const mapping of mappings)
      value = value.replaceAll(
        `127.0.0.1:${mapping.host}`,
        `${mapping.service}:${mapping.container}`,
      );
    env[match[1]!] = value;
  }
  const compose = (args: readonly string[]) =>
    docker(["compose", "--project-directory", root, "--project-name", project, ...args]);
  expect(await compose(["up", "--detach", "--wait"])).toBe(0);
  return {
    network: `${project}_default`,
    env,
    down: async () => {
      await compose(["down", "--volumes"]);
    },
  };
}

/**
 * Starts one container of the image on a read-only root.
 * @param image - Image tag.
 * @param name - Container name; the caller removes it.
 * @param options - Services to join, and extra variables.
 * @returns The container and its published port.
 */
export async function startApp(
  image: string,
  name: string,
  options: { services?: ImageServices; env?: Readonly<Record<string, string>> } = {},
): Promise<AppContainer> {
  const env = { ...options.services?.env, ...options.env };
  const args = ["run", "--detach", "--read-only", "--tmpfs", "/tmp", "--name", name];
  if (options.services !== undefined) args.push("--network", options.services.network);
  for (const [key, value] of Object.entries(env)) args.push("--env", `${key}=${value}`);
  expect(await docker([...args, ...PUBLISH_APP_PORT, image])).toBe(0);
  return { name, port: await appPort(name) };
}

/**
 * Waits for `/healthz` to answer 200.
 * @param app - Running container.
 */
export async function expectReady(app: AppContainer): Promise<void> {
  expect(
    await waitForStatus(`http://127.0.0.1:${app.port}/healthz`, 200),
    await containerLogs(app.name),
  ).toBe(true);
}

/**
 * Proves the start is refused without the store variables: the server lives, never turns ready,
 * and names the missing variable's code.
 * @param app - Container started without services.
 */
export async function expectStartRefused(app: AppContainer): Promise<void> {
  const url = `http://127.0.0.1:${app.port}`;
  expect(await waitForStatus(`${url}/_relkit/v1/health/live`, 200)).toBe(true);
  await Bun.sleep(3_000);
  expect((await fetch(`${url}/healthz`)).status).toBe(503);
  expect(await containerLogs(app.name)).toContain("RELKIT_PROVIDER_ENV_MISSING");
}

/**
 * Starts work through each container and proves the job, the event function and every schedule
 * occurrence ran exactly once across all containers that ran so far.
 * @param targets - Containers that receive one `/work` request each.
 * @param all - Every container whose output counts, running or stopped.
 */
export async function expectWorkOnce(
  targets: readonly AppContainer[],
  all: readonly AppContainer[],
): Promise<void> {
  const before = new Set((await proofs(all)).schedule);
  const tokens: string[] = [];
  for (const target of targets) {
    const token = crypto.randomUUID();
    tokens.push(token);
    const response = await fetch(`http://127.0.0.1:${target.port}/work`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: `http://127.0.0.1:${target.port}` },
      body: JSON.stringify({ token }),
    });
    expect(response.status, await containerLogs(target.name)).toBe(200);
    expect(await response.json()).toEqual({ accepted: true });
  }
  const done = (seen: Awaited<ReturnType<typeof proofs>>) =>
    tokens.every((token) => seen.job.includes(token) && seen.event.includes(token)) &&
    seen.schedule.some((occurrence) => !before.has(occurrence));
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline && !done(await proofs(all))) await Bun.sleep(500);
  // Time for a second delivery of anything, before counting.
  await Bun.sleep(4_000);
  const seen = await proofs(all);
  const logs = (await Promise.all(all.map((app) => containerLogs(app.name)))).join("\n");
  expect(done(seen), logs).toBe(true);
  for (const token of tokens) {
    expect(count(seen.job, token), logs).toBe(1);
    expect(count(seen.event, token), logs).toBe(1);
  }
  expect(seen.schedule, logs).not.toContain("unscheduled");
  expect(new Set(seen.schedule).size, logs).toBe(seen.schedule.length);
}

/**
 * Reads the proof lines of the given containers.
 * @param apps - Containers.
 * @returns Job tokens, event tokens and schedule occurrences, one entry per printed line.
 */
async function proofs(apps: readonly AppContainer[]) {
  const seen = { job: [] as string[], event: [] as string[], schedule: [] as string[] };
  for (const app of apps)
    for (const match of (await containerLogs(app.name)).matchAll(
      /relkit-proof (job|event|schedule) (\S+)/gu,
    ))
      seen[match[1] as keyof typeof seen].push(match[2]!);
  return seen;
}

function count(values: readonly string[], value: string): number {
  return values.filter((item) => item === value).length;
}
