/**
 * Throwaway Redis and Postgres containers for tests that run a real `relkit dev`: an application
 * whose channels, events or jobs need a store connects to the same services in development as in
 * production, so these tests start them in Docker on free loopback ports.
 */
import { spawnSync } from "node:child_process";

const REDIS =
  "redis:7.4.2-alpine@sha256:02419de7eddf55aa5bcf49efb74e88fa8d931b4d77c07eff8a6b2144472b6952";
const POSTGRES =
  "pgvector/pgvector:pg16@sha256:484e838076e04939d27d3e176e91c86eea96236126023be8d3059761122e579f";

/** A running service container. */
export interface ServiceContainer {
  readonly url: string;
  readonly stop: () => void;
}

/**
 * Starts Redis on a free loopback port.
 * @returns Its URL and a function that removes the container.
 */
export function startRedis(): ServiceContainer {
  const id = docker(["run", "--rm", "--detach", "--publish", "127.0.0.1::6379", REDIS]);
  return ready(id, `redis://127.0.0.1:${port(id, 6379)}`, ["redis-cli", "ping"]);
}

/**
 * Starts Postgres on a free loopback port.
 * @returns Its URL and a function that removes the container.
 */
export function startPostgres(): ServiceContainer {
  const id = docker([
    ...["run", "--rm", "--detach", "--publish", "127.0.0.1::5432"],
    ...["--env", "POSTGRES_PASSWORD=dev", "--env", "POSTGRES_DB=app", POSTGRES],
  ]);
  return ready(id, `postgres://postgres:dev@127.0.0.1:${port(id, 5432)}/app`, [
    ...["pg_isready", "--host", "127.0.0.1", "--username", "postgres", "--dbname", "app"],
  ]);
}

function ready(id: string, url: string, probe: readonly string[]): ServiceContainer {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (spawnSync("docker", ["exec", id, ...probe]).status === 0)
      return { url, stop: () => void spawnSync("docker", ["rm", "--force", id]) };
    spawnSync("sleep", ["0.25"]);
  }
  spawnSync("docker", ["rm", "--force", id]);
  throw new Error(`Container ${id} did not become ready`);
}

function port(id: string, containerPort: number): string {
  return docker(["port", id, `${containerPort}/tcp`])
    .split("\n")[0]!
    .split(":")
    .at(-1)!;
}

function docker(args: readonly string[]): string {
  const result = spawnSync("docker", [...args], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`docker ${args[0]} failed: ${result.stderr}`);
  return result.stdout.trim();
}
