/**
 * A Postgres primary and a streaming-replication replica in Docker, for the read-replica
 * conformance (Labs). The replica is a `pg_basebackup -R` hot standby of the primary on a private
 * network; `pause` and `resume` stop and restart its WAL replay, so a write on the primary stays
 * invisible on the replica until replay resumes. Started only with `RELKIT_TEST_DOCKER=1`.
 */
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

const IMAGE =
  "pgvector/pgvector:pg16@sha256:484e838076e04939d27d3e176e91c86eea96236126023be8d3059761122e579f";

/** A running primary and replica. */
export interface PostgresReplicaPair {
  readonly primary: string;
  readonly replica: string;
  /** Pauses WAL replay on the replica. */
  readonly pause: () => Promise<void>;
  /** Resumes WAL replay on the replica. */
  readonly resume: () => Promise<void>;
  /** Runs one statement on the primary with psql and returns its output. */
  readonly query: (text: string) => Promise<string>;
  /** Removes both containers and the network. */
  readonly close: () => Promise<void>;
}

/**
 * Starts the pair.
 * @returns The pair, or undefined without `RELKIT_TEST_DOCKER=1`.
 */
export async function startReplicaPair(): Promise<PostgresReplicaPair | undefined> {
  if (process.env.RELKIT_TEST_DOCKER !== "1") return undefined;
  const id = randomUUID().slice(0, 8);
  const network = `relkit-pg-rep-${id}`;
  const primary = `relkit-pg-primary-${id}`;
  const replica = `relkit-pg-replica-${id}`;
  const close = async () => {
    await docker(["rm", "-f", primary, replica], true);
    await docker(["network", "rm", network], true);
  };
  try {
    await docker(["network", "create", network]);
    await docker([
      ...["run", "-d", "--name", primary, "--network", network],
      ...["-e", "POSTGRES_PASSWORD=relkit", "-p", "127.0.0.1::5432", IMAGE],
      ...["-c", "wal_level=replica", "-c", "max_wal_senders=4", "-c", "hot_standby=on"],
    ]);
    await ready(primary);
    await psql(primary, "create role rep with replication login password 'rep'");
    await docker([
      ...["exec", primary, "sh", "-c"],
      'echo "host replication rep all scram-sha-256" >> "$PGDATA/pg_hba.conf"',
    ]);
    await psql(primary, "select pg_reload_conf()");
    await docker([
      ...["run", "-d", "--name", replica, "--network", network, "--user", "postgres"],
      ...["-e", "PGPASSWORD=rep", "-p", "127.0.0.1::5432", "--entrypoint", "sh", IMAGE, "-c"],
      [
        `pg_basebackup -h ${primary} -U rep -D /var/lib/postgresql/data -R -X stream`,
        "chmod 700 /var/lib/postgresql/data",
        "exec postgres -D /var/lib/postgresql/data -c hot_standby=on",
      ].join(" && "),
    ]);
    await ready(replica);
    const url = async (name: string) =>
      `postgres://postgres:relkit@127.0.0.1:${(await docker(["port", name, "5432"])).split(":").at(-1)}/postgres`;
    return {
      primary: await url(primary),
      replica: await url(replica),
      pause: () => psql(replica, "select pg_wal_replay_pause()").then(() => undefined),
      resume: () => psql(replica, "select pg_wal_replay_resume()").then(() => undefined),
      query: (text) => psql(primary, text),
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}

/**
 * Waits until a server accepts connections.
 * @param name - The container.
 */
async function ready(name: string): Promise<void> {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const answer = await docker(
      ["exec", name, "psql", "-h", "127.0.0.1", "-U", "postgres", "-tAc", "select 1"],
      true,
    );
    if (answer === "1") return;
    await sleep(300);
  }
  throw new Error(`${name} did not become ready`);
}

/**
 * Runs one statement with psql inside a container.
 * @param name - The container.
 * @param text - The statement.
 * @returns Its output.
 */
function psql(name: string, text: string): Promise<string> {
  return docker(["exec", name, "psql", "-h", "127.0.0.1", "-U", "postgres", "-tAc", text]);
}

/**
 * Runs a Docker CLI command.
 * @param args - Arguments.
 * @param tolerate - Return output instead of throwing on failure.
 * @returns Standard output.
 */
function docker(args: readonly string[], tolerate = false): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("docker", [...args], (error, stdout, stderr) => {
      if (error !== null && !tolerate)
        reject(new Error(`docker ${args[0]} failed: ${String(stderr).trim()}`));
      else resolve(String(stdout).trim());
    });
  });
}
