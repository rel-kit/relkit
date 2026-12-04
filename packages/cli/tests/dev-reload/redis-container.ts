/** Starts a throwaway Redis in Docker for a `relkit dev` test whose channels need one. */
import { spawnSync } from "node:child_process";

const IMAGE =
  "redis:7.4.2-alpine@sha256:02419de7eddf55aa5bcf49efb74e88fa8d931b4d77c07eff8a6b2144472b6952";

/** A running Redis container. */
export interface RedisContainer {
  readonly url: string;
  readonly stop: () => void;
}

/**
 * Starts Redis on a free loopback port.
 * @returns Its URL and a function that removes the container.
 */
export function startRedis(): RedisContainer {
  const id = docker(["run", "--rm", "--detach", "--publish", "127.0.0.1::6379", IMAGE]);
  const port = docker(["port", id, "6379/tcp"]).split("\n")[0]!.split(":").at(-1);
  for (let attempt = 0; attempt < 50; attempt += 1)
    if (spawnSync("docker", ["exec", id, "redis-cli", "ping"]).stdout.toString().trim() === "PONG")
      return { url: `redis://127.0.0.1:${port}`, stop: () => void docker(["rm", "--force", id]) };
  docker(["rm", "--force", id]);
  throw new Error("Redis did not start");
}

function docker(args: readonly string[]): string {
  const result = spawnSync("docker", [...args], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`docker ${args[0]} failed: ${result.stderr}`);
  return result.stdout.trim();
}
