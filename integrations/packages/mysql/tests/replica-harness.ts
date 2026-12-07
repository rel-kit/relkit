/**
 * A MySQL source and a GTID replica in Docker, for the read-replica conformance (Labs). Both run with
 * `gtid_mode=ON`; the replica follows the source with `SOURCE_AUTO_POSITION=1`. `pause` and `resume`
 * stop and restart the replica's SQL thread, so a write on the source stays invisible on the replica
 * until it resumes. Started only with `RELKIT_TEST_DOCKER=1`.
 */
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

const IMAGE = "mysql:8.4@sha256:dda33f32f0a2dce4cdbf3ffc3ea4db2a99d8f3fa4f22ad41986995f5b9fa46e5";

/** A running source and replica. */
export interface MysqlReplicaPair {
  readonly primary: string;
  readonly replica: string;
  /** Stops the replica's SQL thread. */
  readonly pause: () => Promise<void>;
  /** Starts the replica's SQL thread again. */
  readonly resume: () => Promise<void>;
  /** Removes both containers and the network. */
  readonly close: () => Promise<void>;
}

/**
 * Starts the pair.
 * @returns The pair, or undefined without `RELKIT_TEST_DOCKER=1`.
 */
export async function startReplicaPair(): Promise<MysqlReplicaPair | undefined> {
  if (process.env.RELKIT_TEST_DOCKER !== "1") return undefined;
  const id = randomUUID().slice(0, 8);
  const network = `relkit-my-rep-${id}`;
  const primary = `relkit-my-primary-${id}`;
  const replica = `relkit-my-replica-${id}`;
  const close = async () => {
    await docker(["rm", "-f", primary, replica], true);
    await docker(["network", "rm", network], true);
  };
  const server = (name: string, serverId: number) =>
    docker([
      ...["run", "-d", "--name", name, "--network", network, "-p", "127.0.0.1::3306"],
      ...["-e", "MYSQL_ROOT_PASSWORD=relkit", "-e", "MYSQL_DATABASE=relkit", IMAGE],
      ...[`--server-id=${serverId}`, "--log-bin=binlog", "--gtid-mode=ON"],
      "--enforce-gtid-consistency=ON",
    ]);
  try {
    await docker(["network", "create", network]);
    await Promise.all([server(primary, 1), server(replica, 2)]);
    await Promise.all([ready(primary), ready(replica)]);
    await mysql(
      primary,
      "create user 'rep'@'%' identified by 'rep'; grant replication slave on *.* to 'rep'@'%';",
    );
    await mysql(
      replica,
      `change replication source to source_host='${primary}', source_user='rep', source_password='rep', source_auto_position=1, get_source_public_key=1; start replica;`,
    );
    const url = async (name: string) =>
      `mysql://root:relkit@127.0.0.1:${(await docker(["port", name, "3306"])).split(":").at(-1)}/relkit`;
    return {
      primary: await url(primary),
      replica: await url(replica),
      pause: () => mysql(replica, "stop replica sql_thread").then(() => undefined),
      resume: () => mysql(replica, "start replica sql_thread").then(() => undefined),
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}

/**
 * Waits until the server answers over TCP, after the image's first-start initialization.
 * @param name - The container.
 */
async function ready(name: string): Promise<void> {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const answer = await docker(
      ["exec", name, "mysql", "-h127.0.0.1", "-uroot", "-prelkit", "-NBe", "select 1"],
      true,
    );
    if (answer.endsWith("1")) return;
    await sleep(500);
  }
  throw new Error(`${name} did not become ready`);
}

/**
 * Runs statements with the mysql client inside a container.
 * @param name - The container.
 * @param text - The statements.
 * @returns Their output.
 */
function mysql(name: string, text: string): Promise<string> {
  return docker(["exec", name, "mysql", "-h127.0.0.1", "-uroot", "-prelkit", "-NBe", text]);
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
