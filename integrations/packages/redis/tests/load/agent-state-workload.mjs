// Agent-state workload for the two-instance harness (design D10 of promote-agent-adapters). One
// operation is one state update of a running agent: `appendJournal` of one streamed event of about
// 200 bytes to one of the level's concurrent runs, as the content sink writes while a model turn
// streams. The operations go to the runs in turn, and each run writes its updates in order, as the
// content sink awaits each append: an update scheduled while its run's previous one is pending
// waits for it, and that wait counts in its time. A level sets `threads` (threads the profile holds), `messages` (messages each thread
// already holds, from earlier runs), `runs` (runs executing at once, each on its own thread and
// owned by one instance) and `rate` (updates per second over both instances).
//
// The prefill gives every thread one finished run with `messages` messages, then accepts and claims
// the level's concurrent runs, and stores their claims under a key of its own for the instances.
// `level.prefill` chooses how: "provider" (the default) goes through the Redis provider, 64 calls
// at a time; "direct" builds the state with the same operations over an in-memory store and writes
// it as the one JSON value of the version-1 layout, because through the provider every update of
// that layout rewrites the whole value and a large prefill would take hours (see the evidence).
import { randomUUID } from "node:crypto";
// RELKIT_LOAD_REDIS_RUNTIME names another build of `@relkit/redis/runtime`, such as the previous
// layout built from an earlier commit, so both layouts run the same workload.
const { createRedisAgentStateProvider, createRedisClient } = await import(
  process.env.RELKIT_LOAD_REDIS_RUNTIME ?? "@relkit/redis/runtime"
);
import { createAgentStateProviderFromStore, emptyAgentState } from "relkit/providers-local";
import { createOperationId } from "relkit/realtime/operation-id";
import { LIMITS, history, startRun } from "./agent-state-runs.mjs";

const DELTA = "y".repeat(120);

/**
 * Fills the profile: `threads` threads with `messages` messages each, then `runs` claimed runs.
 * @param context - `{ url, profile, level }`.
 */
export async function prefill({ url, profile, level }) {
  if (level.prefill === "direct") return prefillDirect(url, profile, level);
  const provider = createRedisAgentStateProvider({ url, profile });
  await provider.ready();
  try {
    const epoch = await provider.getEpoch();
    await parallel(level.threads, 64, (thread) =>
      history(provider, profile, epoch, thread, level.messages),
    );
    const claims = await parallel(level.runs, 64, (run) =>
      startRun(provider, profile, epoch, run, run % level.threads),
    );
    await saveClaims(url, profile, claims);
  } finally {
    await provider.close();
  }
}

/**
 * Builds the version-1 value in memory with the provider's own operations and writes it once.
 * @param url - Redis URL. @param profile - Profile. @param level - Level.
 */
async function prefillDirect(url, profile, level) {
  const state = emptyAgentState();
  const epoch = state.providerEpoch;
  const claims = [];
  // Each thread is built in a state of its own and merged, because every operation copies the
  // state's thread index: building 10 000 threads in one state would take quadratic time.
  for (let thread = 0; thread < level.threads; thread += 1) {
    let own = { ...emptyAgentState(), providerEpoch: epoch };
    const provider = createAgentStateProviderFromStore({
      read: async () => own,
      update: async (change) => {
        const [next, value] = change(own);
        own = next;
        return value;
      },
    });
    await history(provider, profile, epoch, thread, level.messages);
    for (let run = thread; run < level.runs; run += level.threads)
      claims[run] = await startRun(provider, profile, epoch, run, thread);
    for (const index of [
      "threads",
      "createReceipts",
      "runReceipts",
      "controlReceipts",
      "continuationReceipts",
    ])
      Object.assign(state[index], own[index]);
  }
  const client = createRedisClient({ url });
  await client.connect();
  try {
    await client.command("SET", [
      `relkit:agent-state:${encodeURIComponent(profile)}`,
      JSON.stringify(state),
    ]);
  } finally {
    client.close();
  }
  await saveClaims(url, profile, claims);
}

/**
 * Opens one instance's provider and the runs it owns: run `r` belongs to instance `r % instances`;
 * with fewer runs than instances, every instance writes to every run.
 * @param context - `{ url, profile, level, instance }`.
 * @returns The session the worker drives.
 */
export async function open({ url, profile, level, instance }) {
  const provider = createRedisAgentStateProvider({ url, profile });
  await provider.ready();
  const all = await loadClaims(url, profile);
  const instances = level.instances ?? 2;
  const owned = all.filter((_, index) => index % instances === instance);
  const runs = owned.length === 0 ? all : owned;
  const tails = runs.map(() => Promise.resolve());
  return {
    operate: (index) => {
      const slot = Math.floor(index / instances) % runs.length;
      const update = tails[slot].then(() => appendOne(provider, runs[slot], index));
      tails[slot] = update.catch(() => {});
      return update;
    },
    close: () => provider.close(),
  };
}

/** Appends one streamed event to a run. */
async function appendOne(provider, run, index) {
  const value = { type: "text-delta", text: DELTA, occurredAt: new Date().toISOString() };
  await provider.appendJournal({
    ...run.scope,
    threadId: run.threadId,
    runId: run.runId,
    claim: run.claim,
    operationId: createOperationId(),
    semanticDigest: `event-${index}`,
    record: {
      recordId: randomUUID(),
      runId: run.runId,
      kind: "event",
      publicValue: value,
      encodedBytes: JSON.stringify(value).length,
      createdAt: value.occurredAt,
    },
    limits: LIMITS,
  });
}

/** Stores the claimed runs for the instances. */
async function saveClaims(url, profile, claims) {
  const client = createRedisClient({ url });
  await client.connect();
  try {
    await client.command("SET", [`relkit-load:${profile}:runs`, JSON.stringify(claims)]);
  } finally {
    client.close();
  }
}

/** Reads the claimed runs. @returns The runs. */
async function loadClaims(url, profile) {
  const client = createRedisClient({ url });
  await client.connect();
  try {
    return JSON.parse(await client.get(`relkit-load:${profile}:runs`));
  } finally {
    client.close();
  }
}

/**
 * Runs `task(0..count-1)` with at most `concurrency` in flight.
 * @returns The results in order.
 */
async function parallel(count, concurrency, task) {
  const results = Array.from({ length: count });
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, count) }, async () => {
      while (next < count) {
        const index = next++;
        results[index] = await task(index);
      }
    }),
  );
  return results;
}
