/**
 * Runs the sweeps of the Vercel team and the Cloudflare account against stubbed clients: each
 * deletes only the `relkit-test-*` resources older than a day, keeps a run's fresh ones, drops the
 * test databases stamped more than a day ago, and deletes nothing when the team or the account
 * holds anything without the prefix.
 */
import { expect, test } from "bun:test";
import {
  databaseStamp,
  type DatabaseSweepClient,
  type TestDatabase,
} from "../../scripts/newcomer-sweep/databases.ts";
import {
  sweepCloudflareAccount,
  type AccountQueue,
  type AccountWorker,
  type CloudflareSweepClient,
} from "../../scripts/cloudflare-newcomer/sweep.ts";
import { LEFTOVER_AGE_MS } from "../../scripts/railway-newcomer/sweep.ts";
import {
  sweepVercelTeam,
  type TeamProject,
  type VercelSweepClient,
} from "../../scripts/vercel-newcomer/sweep.ts";

const NOW = Date.parse("2026-11-30T12:00:00.000Z");
const OLD = LEFTOVER_AGE_MS + 60_000;
const RECENT = 5 * 60_000;
const ago = (ageMs: number) => new Date(NOW - ageMs).toISOString();

/**
 * Builds a stub Postgres server holding the given databases.
 * @param databases - Name and comment of each.
 * @returns The client and the names it was asked to drop.
 */
function postgres(databases: readonly TestDatabase[]) {
  const drops: string[] = [];
  const client: DatabaseSweepClient = {
    databases: async () => databases,
    drop: async (name) => void drops.push(name),
  };
  return { client, drops };
}

const stamped = (name: string, ageMs: number): TestDatabase => ({
  name,
  comment: databaseStamp(new Date(NOW - ageMs)),
});

const DATABASES = [
  stamped("relkit_test_old", OLD),
  stamped("relkit_test_recent", RECENT),
  { name: "relkit_test_unstamped", comment: null },
];

function vercel(projects: readonly TeamProject[]) {
  const deletions: string[] = [];
  const client: VercelSweepClient = {
    projects: async () => projects,
    deleteProject: async (id) => void deletions.push(id),
  };
  return { client, deletions };
}

const project = (name: string, ageMs: number): TeamProject => ({
  id: `prj-${name}`,
  name,
  createdAt: NOW - ageMs,
});

test("Vercel: deletes the old test projects and databases and keeps the recent ones", async () => {
  const { client, deletions } = vercel([
    project("relkit-test-old", OLD),
    project("relkit-test-sibling", RECENT),
    project("relkit-test-almost-a-day", LEFTOVER_AGE_MS - 60_000),
  ]);
  const server = postgres(DATABASES);
  const outcome = await sweepVercelTeam(client, server.client, NOW);
  expect(deletions).toEqual(["prj-relkit-test-old"]);
  expect(outcome.kept).toEqual(["relkit-test-sibling", "relkit-test-almost-a-day"]);
  expect(server.drops).toEqual(["relkit_test_old"]);
});

test("Vercel: refuses and deletes nothing in a team that holds another project", async () => {
  const { client, deletions } = vercel([
    project("relkit-test-old", OLD),
    project("my-relkit-test-app", OLD),
  ]);
  const server = postgres(DATABASES);
  await expect(sweepVercelTeam(client, server.client, NOW)).rejects.toThrow(
    "Refusing to sweep: the Vercel team holds 1 project(s) without the relkit-test- prefix (my-relkit-test-app)",
  );
  expect(deletions).toEqual([]);
  expect(server.drops).toEqual([]);
});

function cloudflare(workers: readonly AccountWorker[], queues: readonly AccountQueue[]) {
  const calls: string[] = [];
  const client: CloudflareSweepClient = {
    workers: async () => workers,
    queues: async () => queues,
    detachConsumer: async (queue, consumer) => void calls.push(`detach ${queue} ${consumer}`),
    deleteWorker: async (name) => void calls.push(`worker ${name}`),
    deleteQueue: async (queue) => void calls.push(`queue ${queue}`),
  };
  return { client, calls };
}

const worker = (name: string, ageMs: number): AccountWorker => ({ name, createdAt: ago(ageMs) });
const queue = (name: string, ageMs: number): AccountQueue => ({
  id: `q-${name}`,
  name: `${name}-relkit-work`,
  createdAt: ago(ageMs),
  consumers: [`c-${name}`],
});

test("Cloudflare: detaches, then deletes the old Worker and queue, and keeps the recent ones", async () => {
  const { client, calls } = cloudflare(
    [worker("relkit-test-old", OLD), worker("relkit-test-sibling", RECENT)],
    [queue("relkit-test-old", OLD), queue("relkit-test-sibling", RECENT)],
  );
  const server = postgres(DATABASES);
  const outcome = await sweepCloudflareAccount(client, server.client, NOW);
  expect(calls).toEqual([
    "detach q-relkit-test-old c-relkit-test-old",
    "worker relkit-test-old",
    "queue q-relkit-test-old",
  ]);
  expect(outcome.kept).toEqual(["relkit-test-sibling", "relkit-test-sibling-relkit-work"]);
  expect(server.drops).toEqual(["relkit_test_old"]);
});

test("Cloudflare: refuses and deletes nothing when the account holds another Worker or queue", async () => {
  for (const [workers, queues, name] of [
    [[worker("billing-api", OLD)], [queue("relkit-test-old", OLD)], "billing-api"],
    [[worker("relkit-test-old", OLD)], [{ ...queue("x", OLD), name: "orders" }], "orders"],
  ] as const) {
    const { client, calls } = cloudflare(workers, queues);
    const server = postgres(DATABASES);
    await expect(sweepCloudflareAccount(client, server.client, NOW)).rejects.toThrow(
      `Refusing to sweep: the Cloudflare account holds 1 Worker(s) or queue(s) without the relkit-test- prefix (${name})`,
    );
    expect(calls).toEqual([]);
    expect(server.drops).toEqual([]);
  }
});

test("an empty team and an empty account are swept without deleting anything", async () => {
  const server = postgres([]);
  expect(await sweepVercelTeam(vercel([]).client, server.client, NOW)).toEqual({
    deleted: [],
    kept: [],
    dropped: [],
  });
  const account = cloudflare([], []);
  expect(await sweepCloudflareAccount(account.client, server.client, NOW)).toEqual({
    workers: [],
    queues: [],
    kept: [],
    dropped: [],
  });
  expect(account.calls).toEqual([]);
  expect(server.drops).toEqual([]);
});
