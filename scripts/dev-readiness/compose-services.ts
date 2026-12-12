/**
 * Starts the development services of a generated project's `compose.yaml` before its first
 * measured start, as its README tells a developer to, and removes them with their volumes after
 * the last. Each run publishes on free loopback ports, written to a `compose.override.yaml` and
 * into `.env.local`, so a service already listening on the file's fixed port does not clash. A
 * project without `compose.yaml` needs no service.
 */
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ownedNativePromise } from "@relkit/cli/tooling";
import { Effect } from "effect";

/** One published port of one service. */
interface PortMapping {
  readonly service: string;
  readonly host: number;
  readonly container: number;
}

/**
 * Starts the project's services for the caller's Scope.
 * @param projectRoot - Generated project root.
 * @returns Completion once every service is healthy; the Scope stops and removes them.
 */
export const composeServices = (projectRoot: string) =>
  Effect.acquireRelease(
    ownedNativePromise("benchmark.compose.up", () => startCompose(projectRoot)),
    (stop) => Effect.promise(() => stop()),
  );

/**
 * Starts the services and returns the command that removes them.
 * @param projectRoot - Generated project root.
 * @returns A function that stops the services and deletes their volumes.
 */
export async function startCompose(projectRoot: string): Promise<() => Promise<void>> {
  const text = await readFile(join(projectRoot, "compose.yaml"), "utf8").catch(() => undefined);
  if (text === undefined) return async () => {};
  const project = `relkit-readiness-${crypto.randomUUID().slice(0, 8)}`;
  const mappings = await Promise.all(
    publishedPorts(text).map(async (mapping) => ({ ...mapping, free: await freePort() })),
  );
  const services = [...new Set(mappings.map((mapping) => mapping.service))];
  await writeFile(
    join(projectRoot, "compose.override.yaml"),
    [
      "services:",
      ...services.flatMap((service) => [
        `  ${service}:`,
        `    ports: !override [${mappings
          .filter((mapping) => mapping.service === service)
          .map((mapping) => `"127.0.0.1:${mapping.free}:${mapping.container}"`)
          .join(", ")}]`,
      ]),
      "",
    ].join("\n"),
  );
  const envPath = join(projectRoot, ".env.local");
  let env = await readFile(envPath, "utf8").catch(() => "");
  for (const mapping of mappings)
    env = env.replaceAll(`127.0.0.1:${mapping.host}`, `127.0.0.1:${mapping.free}`);
  await writeFile(envPath, env);
  await compose(projectRoot, project, ["up", "--detach", "--wait"]);
  // The project name alone identifies the services, so removal works after the root is deleted.
  return () => compose(tmpdir(), project, ["down", "--volumes"]);
}

/**
 * Points another project created from the same template at services {@link startCompose} started
 * for `from`, by copying the `.env.local` it rewrote to their free ports. Without this a fresh
 * project keeps the template's fixed ports, where nothing listens on a clean host.
 * @param from - Project whose services are running.
 * @param to - Newly created project of the same template.
 * @returns Completion; a no-op when `from` started no services.
 */
export async function shareServices(from: string, to: string): Promise<void> {
  const started = await readFile(join(from, "compose.override.yaml"), "utf8").catch(
    () => undefined,
  );
  if (started === undefined) return;
  await writeFile(join(to, ".env.local"), await readFile(join(from, ".env.local"), "utf8"));
}

/**
 * Reads the loopback ports a `compose.yaml` publishes, by service.
 * @param text - The file's text.
 * @returns Each `127.0.0.1:<host>:<container>` mapping with its service name.
 */
export function publishedPorts(text: string): readonly PortMapping[] {
  const mappings: PortMapping[] = [];
  let service: string | undefined;
  let inServices = false;
  for (const line of text.split("\n")) {
    if (/^\S/u.test(line)) inServices = line.startsWith("services:");
    const name = /^ {2}([\w.-]+):\s*$/u.exec(line);
    if (inServices && name !== null) service = name[1];
    if (service === undefined || !inServices) continue;
    for (const match of line.matchAll(/127\.0\.0\.1:(\d+):(\d+)/gu))
      mappings.push({ service, host: Number(match[1]), container: Number(match[2]) });
  }
  return mappings;
}

async function compose(cwd: string, project: string, args: readonly string[]): Promise<void> {
  const child = Bun.spawn(["docker", "compose", "--project-name", project, ...args], {
    cwd,
    stdout: "inherit",
    stderr: "inherit",
  });
  const code = await child.exited;
  if (code !== 0) throw new Error(`docker compose ${args.join(" ")} failed (${code})`);
}

function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() =>
        typeof address === "object" && address !== null
          ? resolvePort(address.port)
          : reject(new Error("No free port")),
      );
    });
  });
}
