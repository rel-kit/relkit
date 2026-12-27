/**
 * Throwaway Redis, Postgres and MinIO containers for tests that run a real `relkit dev`: an application
 * whose channels, events or jobs need a store connects to the same services in development as in
 * production, so these tests start them in Docker on free loopback ports.
 */
import { spawnSync } from "node:child_process";

const REDIS =
  "redis:7.4.2-alpine@sha256:02419de7eddf55aa5bcf49efb74e88fa8d931b4d77c07eff8a6b2144472b6952";
const MINIO =
  "ghcr.io/teableio/minio@sha256:a1ea29fa28355559ef137d71fc570e508a214ec84ff8083e39bc5428980b015e";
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

/** A running MinIO with one bucket. */
export interface MinioContainer extends ServiceContainer {
  readonly bucket: string;
  readonly region: string;
  readonly credentials: { readonly accessKeyId: string; readonly secretAccessKey: string };
}

/**
 * Starts MinIO on a free loopback port with one bucket; each folder under `/data` is a bucket.
 * @param bucket - The bucket name.
 * @returns Its endpoint as `url`, the bucket, the credentials and a function that removes it.
 */
export function startMinio(bucket = "relkit"): MinioContainer {
  const credentials = { accessKeyId: "relkit-test", secretAccessKey: "relkit-test-password" };
  const id = docker([
    ...["run", "--rm", "--detach", "--publish", "127.0.0.1::9000"],
    ...["--env", `MINIO_ROOT_USER=${credentials.accessKeyId}`],
    ...["--env", `MINIO_ROOT_PASSWORD=${credentials.secretAccessKey}`],
    ...["--entrypoint", "sh", MINIO, "-c", `mkdir -p /data/${bucket} && minio server /data`],
  ]);
  // Its health check passes before the S3 API is up; the API answers this unsigned request with 403.
  const probe = String.raw`exec 3<>/dev/tcp/127.0.0.1/9000 && printf 'GET /${bucket}/ready HTTP/1.1\r\nHost: s3\r\nConnection: close\r\n\r\n' >&3 && read -r status <&3 && [[ $status == *' 403 '* ]]`;
  const service = ready(id, `http://127.0.0.1:${port(id, 9000)}`, ["bash", "-c", probe]);
  return { ...service, bucket, region: "us-east-1", credentials };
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
