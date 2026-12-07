/**
 * A MongoDB replica set of a primary and one secondary in Docker, for the read-replica conformance
 * (Labs). The secondary has priority 0, so it never takes over. `pause` and `resume` turn the
 * `stopReplProducer` fail point on and off on the secondary, so a write on the primary stays
 * invisible there until it resumes; the servers run with test commands enabled for that. Each
 * member is reached directly; the primary URL acknowledges writes with `w=1`, since a paused
 * secondary cannot acknowledge a majority. Started only with `RELKIT_TEST_DOCKER=1`.
 */
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

const IMAGE = "mongo:8.0@sha256:9441accde1ef1963cd2c03f8b375d0e68fd0eec1ee087fb5735a4a688023e4f4";

/** A running primary and secondary. */
export interface MongoReplicaPair {
  readonly primary: string;
  readonly replica: string;
  /** Stops the secondary applying the oplog. */
  readonly pause: () => Promise<void>;
  /** Lets the secondary apply the oplog again. */
  readonly resume: () => Promise<void>;
  /** Removes both containers and the network. */
  readonly close: () => Promise<void>;
}

/**
 * Starts the replica set.
 * @returns The pair, or undefined without `RELKIT_TEST_DOCKER=1`.
 */
export async function startReplicaPair(): Promise<MongoReplicaPair | undefined> {
  if (process.env.RELKIT_TEST_DOCKER !== "1") return undefined;
  const id = randomUUID().slice(0, 8);
  const network = `relkit-mg-rep-${id}`;
  const primary = `relkit-mg-primary-${id}`;
  const replica = `relkit-mg-replica-${id}`;
  const close = async () => {
    await docker(["rm", "-f", primary, replica], true);
    await docker(["network", "rm", network], true);
  };
  const server = (name: string) =>
    docker([
      ...["run", "-d", "--name", name, "--network", network, "-p", "127.0.0.1::27017", IMAGE],
      ...["--replSet", "rs0", "--bind_ip_all", "--setParameter", "enableTestCommands=1"],
    ]);
  try {
    await docker(["network", "create", network]);
    await Promise.all([server(primary), server(replica)]);
    await Promise.all([
      eval_(primary, "db.adminCommand({ ping: 1 }).ok", true),
      eval_(replica, "1", true),
    ]);
    await eval_(
      primary,
      `rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "${primary}:27017", priority: 2 }, { _id: 1, host: "${replica}:27017", priority: 0 }] }).ok`,
    );
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      const states = await eval_(
        primary,
        "rs.status().members.map((member) => member.stateStr).join(',')",
        true,
      );
      if (states === "PRIMARY,SECONDARY") break;
      await sleep(500);
    }
    const port = async (name: string) => (await docker(["port", name, "27017"])).split(":").at(-1);
    const failPoint = (mode: string) =>
      eval_(
        replica,
        `db.adminCommand({ configureFailPoint: "stopReplProducer", mode: "${mode}" }).ok`,
      ).then(() => undefined);
    return {
      primary: `mongodb://127.0.0.1:${await port(primary)}/relkit?directConnection=true&w=1`,
      replica: `mongodb://127.0.0.1:${await port(replica)}/relkit?directConnection=true&readPreference=secondary`,
      pause: () => failPoint("alwaysOn"),
      resume: () => failPoint("off"),
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}

/**
 * Runs a mongosh expression inside a container, retrying until it answers when `wait` is set.
 * @param name - The container.
 * @param expression - The expression.
 * @param wait - Retry until the server answers.
 * @returns Its printed value.
 */
async function eval_(name: string, expression: string, wait = false): Promise<string> {
  const deadline = Date.now() + 90_000;
  for (;;) {
    const answer = await docker(["exec", name, "mongosh", "--quiet", "--eval", expression], wait);
    if (!wait || (answer !== "" && !answer.includes("Error"))) return answer;
    if (Date.now() > deadline) throw new Error(`${name} did not answer`);
    await sleep(500);
  }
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
