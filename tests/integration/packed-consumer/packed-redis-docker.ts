/** Owns one labeled native Redis container and joins its removal after packed provider probes. */
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { Effect, Schema } from "effect";
import { scaffoldNative } from "../../../scripts/scaffold-native.js";

/** The Redis image of the generated `compose.yaml`. */
const REDIS_IMAGE =
  "redis:7.4.2-alpine@sha256:02419de7eddf55aa5bcf49efb74e88fa8d931b4d77c07eff8a6b2144472b6952";

/** Runs one Docker command and returns its trimmed output. */
interface DockerClient {
  readonly command: (
    args: readonly string[],
    operation: string,
    options?: { readonly timeoutMs?: number },
  ) => Promise<string>;
}

/** Docker through its command line, with a per-command timeout. */
function createDockerClient(): DockerClient {
  return {
    command: (args, operation, options = {}) =>
      new Promise((resolve, reject) => {
        execFile("docker", [...args], { timeout: options.timeoutMs ?? 15_000 }, (error, stdout) => {
          if (error) reject(new Error(`${operation} failed: ${error.message}`));
          else resolve(stdout.trim());
        });
      }),
  };
}

/** Lists the ids of the containers that carry every label. */
async function containers(docker: DockerClient, labels: Record<string, string>) {
  const filters = Object.entries(labels).flatMap(([key, value]) => [
    "--filter",
    `label=${key}=${value}`,
  ]);
  const output = await docker.command(
    ["ps", "--all", "--quiet", ...filters],
    "Packed Redis containers",
  );
  return output.split("\n").filter(Boolean);
}

/** Waits until the container's health check passes and returns its published Redis port. */
async function waitForHealthy(docker: DockerClient, name: string, timeoutMs: number) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const status = await docker.command(
      ["inspect", "--format", "{{.State.Health.Status}}", name],
      "Packed Redis health",
    );
    if (status === "healthy") break;
    if (Date.now() > deadline) throw new Error(`Packed Redis is ${status} after ${timeoutMs} ms`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const port = await docker.command(["port", name, "6379/tcp"], "Packed Redis port");
  return port.split("\n")[0]?.split(":").at(-1);
}

const HostLimits = Schema.Struct({
  Memory: Schema.Literal(536_870_912),
  MemorySwap: Schema.Literal(536_870_912),
  NanoCpus: Schema.Literal(1_000_000_000),
  PidsLimit: Schema.Literal(128),
});

/** Starts the repository's digest-pinned Redis image with explicit native host limits. */
function startRedis(docker: DockerClient, name: string) {
  return docker.command(
    [
      "run",
      "--detach",
      "--name",
      name,
      "--label",
      `dev.relkit.packed-mixed=${name}`,
      "--publish",
      "127.0.0.1::6379",
      "--memory",
      "512m",
      "--memory-swap",
      "512m",
      "--cpus",
      "1",
      "--pids-limit",
      "128",
      "--health-cmd",
      "redis-cli ping",
      "--health-interval",
      "1s",
      "--health-retries",
      "30",
      REDIS_IMAGE,
    ],
    "Packed Redis acquisition",
    { timeoutMs: 60_000 },
  );
}

/** Removes only the unique labeled container and proves its own anonymous volumes disappeared. */
async function releaseRedis(docker: DockerClient, name: string, root: string): Promise<void> {
  const labels = { "dev.relkit.packed-mixed": name };
  const removedVolumes: string[] = [];
  for (const container of await containers(docker, labels)) {
    const mounts = await docker.command(
      [
        "inspect",
        "--format",
        '{{range .Mounts}}{{if eq .Type "volume"}}{{println .Name}}{{end}}{{end}}',
        container,
      ],
      "Packed Redis owned volume names",
    );
    removedVolumes.push(...mounts.split("\n").filter(Boolean));
    await docker.command(
      ["container", "rm", "--force", "--volumes", container],
      "Packed Redis removal",
    );
  }
  assert.deepEqual(await containers(docker, labels), []);
  const volumes = (
    await docker.command(
      ["volume", "ls", "--format", "{{.Name}}"],
      "Packed Redis remaining volumes",
    )
  ).split("\n");
  const remainingVolumes = removedVolumes.filter((volume) => volumes.includes(volume));
  assert.deepEqual(remainingVolumes, []);
  await writeFile(
    join(root, "docker-cleanup.json"),
    JSON.stringify({ name, remaining: [], removedVolumes, remainingVolumes }, null, 2),
  );
}

/** Acquires a healthy loopback-only Redis endpoint within the caller's Scope. */
export const packedRedisEndpoint = Effect.fn("PackedMixed.redisEndpoint")(function* (root: string) {
  const docker = createDockerClient();
  const name = `relkit-packed-mixed-${crypto.randomUUID()}`;
  yield* Effect.acquireRelease(Effect.succeed(name), () =>
    scaffoldNative("packed.redis.release", () => releaseRedis(docker, name, root)).pipe(
      Effect.orDie,
    ),
  );
  yield* scaffoldNative("packed.redis.start", () => startRedis(docker, name));
  const host = yield* scaffoldNative("packed.redis.nativeLimits", () =>
    docker.command(
      ["inspect", "--format", "{{json .HostConfig}}", name],
      "Packed Redis native limits",
    ),
  );
  const limits = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(HostLimits))(host);
  const mounts = yield* scaffoldNative("packed.redis.mounts", () =>
    docker.command(["inspect", "--format", "{{json .Mounts}}", name], "Packed Redis owned mounts"),
  );
  const port = yield* scaffoldNative("packed.redis.ready", () =>
    waitForHealthy(docker, name, 45_000),
  );
  assert.ok(port, "Owned Redis has no published loopback port");
  yield* scaffoldNative("packed.redis.receipt", () =>
    writeFile(
      join(root, "docker.json"),
      JSON.stringify(
        { container: name, port, limits, mounts: JSON.parse(mounts) as unknown },
        null,
        2,
      ),
    ),
  );
  return `redis://127.0.0.1:${port}`;
});
