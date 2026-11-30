/**
 * Sweep of what a cancelled Cloudflare newcomer run leaves behind: the run deletes its Worker (with
 * its Durable Objects), its work queue and its database in a `finally` block, which never runs when
 * the runner is cancelled. A run first detaches and deletes the `relkit-test-*` queues older than a
 * day, deletes the `relkit-test-*` Workers older than a day, then drops the `relkit_test_*`
 * databases stamped more than a day ago. It deletes by name, so it refuses to delete anything when
 * the account holds a Worker or a queue without that prefix: such an account is not the one used
 * for nothing else.
 *
 *   bun scripts/cloudflare-newcomer/sweep.ts
 *
 * Reads `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `RELKIT_TEST_CLOUDFLARE_DATABASE_URL`.
 */
import {
  postgresSweepClient,
  sweepTestDatabases,
  type DatabaseSweepClient,
} from "../newcomer-sweep/databases.js";
import { LEFTOVER_AGE_MS, TEST_PROJECT_PREFIX } from "../railway-newcomer/sweep.js";

/** A Worker of the account. */
export interface AccountWorker {
  readonly name: string;
  /** ISO 8601 creation time. */
  readonly createdAt: string;
}

/** A queue of the account with its consumers. */
export interface AccountQueue {
  readonly id: string;
  readonly name: string;
  /** ISO 8601 creation time. */
  readonly createdAt: string;
  readonly consumers: readonly string[];
}

/** The Cloudflare operations the sweep needs, in the order the test's own cleanup uses them. */
export interface CloudflareSweepClient {
  workers(): Promise<readonly AccountWorker[]>;
  queues(): Promise<readonly AccountQueue[]>;
  /** Cloudflare refuses to delete a queue that still has a consumer. */
  detachConsumer(queueId: string, consumerId: string): Promise<void>;
  /** Deletes the Worker and its Durable Object namespaces. */
  deleteWorker(name: string): Promise<void>;
  deleteQueue(queueId: string): Promise<void>;
}

/** What one sweep did. */
export interface CloudflareSweepOutcome {
  readonly workers: readonly string[];
  readonly queues: readonly string[];
  readonly kept: readonly string[];
  readonly dropped: readonly string[];
}

const old = (createdAt: string, now: number) => {
  const created = Date.parse(createdAt);
  return Number.isFinite(created) && now - created > LEFTOVER_AGE_MS;
};

/**
 * Deletes the test Workers, queues and databases older than a day, after checking that the account
 * holds nothing else. The refusal comes before any deletion, the databases' included.
 * @param client - Cloudflare operations.
 * @param databases - Postgres operations on the test's server.
 * @param now - Current time in milliseconds.
 * @param log - Progress output.
 * @returns The Workers and queues deleted, the recent names kept, and the databases dropped.
 */
export async function sweepCloudflareAccount(
  client: CloudflareSweepClient,
  databases: DatabaseSweepClient,
  now: number,
  log: (message: string) => void = () => undefined,
): Promise<CloudflareSweepOutcome> {
  const workers = await client.workers();
  const queues = await client.queues();
  const foreign = [...workers, ...queues]
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith(TEST_PROJECT_PREFIX));
  if (foreign.length > 0)
    throw new Error(
      `Refusing to sweep: the Cloudflare account holds ${foreign.length} Worker(s) or queue(s) ` +
        `without the ${TEST_PROJECT_PREFIX} prefix (${foreign.join(", ")}). ` +
        "The newcomer test needs an account used for nothing else.",
    );
  const oldQueues = queues.filter((queue) => old(queue.createdAt, now));
  const oldWorkers = workers.filter((worker) => old(worker.createdAt, now));
  const kept = [...workers, ...queues]
    .filter((entry) => !old(entry.createdAt, now))
    .map((entry) => entry.name);
  for (const queue of oldQueues)
    for (const consumer of queue.consumers) await client.detachConsumer(queue.id, consumer);
  for (const worker of oldWorkers) {
    await client.deleteWorker(worker.name);
    log(`Deleted Worker ${worker.name}, created ${worker.createdAt}`);
  }
  for (const queue of oldQueues) {
    await client.deleteQueue(queue.id);
    log(`Deleted queue ${queue.name}, created ${queue.createdAt}`);
  }
  log(
    `Swept the account: ${oldWorkers.length} Worker(s) and ${oldQueues.length} queue(s) deleted, ` +
      `${kept.length} recent kept`,
  );
  const { dropped } = await sweepTestDatabases(databases, now, log);
  return {
    workers: oldWorkers.map((worker) => worker.name),
    queues: oldQueues.map((queue) => queue.name),
    kept,
    dropped,
  };
}

/**
 * Creates the client over the Cloudflare REST API for one account.
 * @param token - API token with Workers and Queues edit permissions.
 * @param accountId - Account ID.
 * @returns The live client.
 */
export function cloudflareSweepClient(token: string, accountId: string): CloudflareSweepClient {
  const base = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}`;
  const api = async <T>(method: string, path: string) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
    });
    const answer = (await response.json()) as {
      success?: boolean;
      result: T;
      result_info?: { page?: number; total_pages?: number };
      errors?: unknown;
    };
    if (!response.ok || answer.success === false)
      throw new Error(
        `${method} ${path} answered ${response.status}: ${JSON.stringify(answer.errors)}`,
      );
    return { result: answer.result, pages: answer.result_info?.total_pages ?? 1 };
  };
  return {
    workers: async () => {
      const { result } = await api<{ id: string; created_on: string }[]>("GET", "/workers/scripts");
      return result.map((script) => ({ name: script.id, createdAt: script.created_on }));
    },
    queues: async () => {
      const all: AccountQueue[] = [];
      for (let page = 1; ; page += 1) {
        const { result, pages } = await api<
          {
            queue_id: string;
            queue_name: string;
            created_on: string;
            consumers?: { consumer_id: string }[];
          }[]
        >("GET", `/queues?page=${page}&per_page=100`);
        for (const queue of result)
          all.push({
            id: queue.queue_id,
            name: queue.queue_name,
            createdAt: queue.created_on,
            consumers: (queue.consumers ?? []).map((consumer) => consumer.consumer_id),
          });
        if (page >= pages || result.length === 0) return all;
      }
    },
    detachConsumer: async (queueId, consumerId) =>
      void (await api("DELETE", `/queues/${queueId}/consumers/${consumerId}`)),
    deleteWorker: async (name) =>
      void (await api("DELETE", `/workers/scripts/${encodeURIComponent(name)}?force=true`)),
    deleteQueue: async (queueId) => void (await api("DELETE", `/queues/${queueId}`)),
  };
}

async function main(): Promise<void> {
  const { CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, RELKIT_TEST_CLOUDFLARE_DATABASE_URL } =
    process.env;
  if (!CLOUDFLARE_API_TOKEN || !CLOUDFLARE_ACCOUNT_ID)
    throw new Error(
      "Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID: the sweep runs only in an account used for nothing else.",
    );
  if (!RELKIT_TEST_CLOUDFLARE_DATABASE_URL)
    throw new Error("Set RELKIT_TEST_CLOUDFLARE_DATABASE_URL: the sweep drops leftover databases.");
  await sweepCloudflareAccount(
    cloudflareSweepClient(CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID),
    postgresSweepClient(RELKIT_TEST_CLOUDFLARE_DATABASE_URL),
    Date.now(),
    (message) => console.log(message),
  );
}

if (import.meta.main) await main();
