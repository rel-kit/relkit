// Checks of the Redis agent-state stored layout (task 5.2 of promote-agent-adapters): concurrent
// runs on different threads do not retry against each other, the application's run capacity holds
// across instances, receipts expire, and state of the previous layout (one JSON value per profile)
// is moved to the new one with its epoch.
import { strict as assert } from "node:assert";
import { createAgentStateProviderFromStore, emptyAgentState } from "relkit/providers-local";
import {
  LIMITS,
  acceptRequest,
  append,
  createThread,
  scopeOf,
  scriptCalls,
  startRun,
} from "./redis-agent-state-fixtures.mjs";

/**
 * Runs every check.
 * @param api - `createRedisClient` and `createRedisAgentStateProvider` from `@relkit/redis/runtime`.
 * @param options - Server URL and a unique prefix.
 */
export async function checkAgentStateLayout(api, { url, prefix }) {
  await updatesDoNotRetry(api, url, `${prefix}-no-retry`);
  await runCapacityHolds(api, url, `${prefix}-capacity`);
  await receiptsExpire(api, url, `${prefix}-receipts`);
  await previousLayoutMoves(api, url, `${prefix}-previous-layout`);
}

/**
 * Two instances each run eight agents on threads of their own; the 16 runs append 25 records
 * each at the same time, each run in order, as a run writes its journal. Each update reads its
 * state once and writes it once; a layout that keeps every thread in one value retries every
 * update that lost a race against a run on another thread.
 */
export async function updatesDoNotRetry(
  { createRedisClient, createRedisAgentStateProvider },
  url,
  profile,
) {
  const instances = [
    createRedisAgentStateProvider({ url, profile }),
    createRedisAgentStateProvider({ url, profile }),
  ];
  await Promise.all(instances.map((instance) => instance.ready()));
  const admin = createRedisClient({ url });
  await admin.connect();
  try {
    const epoch = await instances[0].getEpoch();
    const runs = [];
    for (let thread = 0; thread < 16; thread += 1) {
      const instance = instances[thread % 2];
      runs.push({ instance, ...(await startRun(instance, profile, epoch, thread)) });
    }
    const perRun = 25;
    const updates = perRun * runs.length;
    const before = await scriptCalls(admin);
    await Promise.all(
      runs.map(async (run) => {
        for (let index = 0; index < perRun; index += 1) await append(run, index);
      }),
    );
    const calls = (await scriptCalls(admin)) - before;
    assert.ok(
      calls <= 2 * updates,
      `at most one read script and one write script per update, so no update retried: ${calls} scripts for ${updates} updates`,
    );
    for (const run of runs) {
      const page = await instances[0].readJournal({
        ...run.scope,
        threadId: run.threadId,
        after: { ...run.checkpoint },
        limit: 100,
        maxEncodedBytes: 1_048_576,
      });
      assert.equal(page.records.length, 25, `${run.threadId} holds all of its updates`);
    }
  } finally {
    admin.close();
    await Promise.all(instances.map((instance) => instance.close()));
  }
}

/**
 * Two instances accept runs on six threads at once with room for four: exactly four are accepted,
 * though no instance reads the other threads.
 */
export async function runCapacityHolds({ createRedisAgentStateProvider }, url, profile) {
  const instances = [
    createRedisAgentStateProvider({ url, profile }),
    createRedisAgentStateProvider({ url, profile }),
  ];
  await Promise.all(instances.map((instance) => instance.ready()));
  try {
    const epoch = await instances[0].getEpoch();
    const threads = [];
    for (let thread = 0; thread < 6; thread += 1) {
      const scope = scopeOf(profile, epoch, thread);
      await createThread(instances[0], scope, `thread-${thread}`);
      threads.push({ scope, threadId: `thread-${thread}`, instance: instances[thread % 2] });
    }
    const limits = { ...LIMITS, maxActiveRunsPerApplication: 4 };
    const outcomes = await Promise.allSettled(
      threads.map(({ scope, threadId, instance }) =>
        instance.acceptRun(acceptRequest(scope, threadId, `capacity-${threadId}`, limits)),
      ),
    );
    const accepted = outcomes.filter((outcome) => outcome.status === "fulfilled").length;
    const refused = outcomes
      .filter((outcome) => outcome.status === "rejected")
      .map((outcome) => outcome.reason?.code);
    assert.equal(accepted, 4, "the application's run capacity holds across instances");
    assert.deepEqual(refused, ["AGENT_PROVIDER_OVERLOADED", "AGENT_PROVIDER_OVERLOADED"]);
  } finally {
    await Promise.all(instances.map((instance) => instance.close()));
  }
}

/** A run receipt is its own key and expires with its window. */
export async function receiptsExpire(
  { createRedisClient, createRedisAgentStateProvider },
  url,
  profile,
) {
  const provider = createRedisAgentStateProvider({ url, profile });
  await provider.ready();
  const admin = createRedisClient({ url });
  await admin.connect();
  try {
    const epoch = await provider.getEpoch();
    const scope = scopeOf(profile, epoch, 0);
    await createThread(provider, scope, "thread-0");
    const request = acceptRequest(scope, "thread-0", "receipt", LIMITS);
    await provider.acceptRun({
      ...request,
      receiptExpiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    const [, keys] = await admin.scan(
      "0",
      `relkit:agent-state:v2:{${encodeURIComponent(profile)}}:run-receipt:*`,
      1_000,
    );
    assert.equal(keys.length, 1, "the run receipt is a key of its own");
    const ttl = await admin.ttl(keys[0]);
    assert.ok(ttl > 0 && ttl <= 60_000, `the receipt expires with its window (${ttl} ms)`);
  } finally {
    admin.close();
    await provider.close();
  }
}

/**
 * State of the previous layout keeps its threads, runs, claims and epoch: the first instance to
 * start moves it to the new layout and removes the old value.
 */
export async function previousLayoutMoves(
  { createRedisClient, createRedisAgentStateProvider },
  url,
  profile,
) {
  let state = emptyAgentState();
  const memory = createAgentStateProviderFromStore({
    read: async () => state,
    update: async (change) => {
      const [next, value] = change(state);
      state = next;
      return value;
    },
  });
  const run = await startRun(memory, profile, state.providerEpoch, 0);
  await append(run, 0);
  const legacy = `relkit:agent-state:${encodeURIComponent(profile)}`;
  const admin = createRedisClient({ url });
  await admin.connect();
  await admin.set(legacy, JSON.stringify(state));
  const instances = [
    createRedisAgentStateProvider({ url, profile }),
    createRedisAgentStateProvider({ url, profile }),
  ];
  try {
    await Promise.all(instances.map((instance) => instance.ready()));
    assert.equal(await instances[1].getEpoch(), state.providerEpoch, "the epoch is kept");
    assert.equal(await admin.has(legacy), false, "the previous value is removed");
    await append({ ...run, instance: instances[1] }, 1);
    const page = await instances[0].readJournal({
      ...run.scope,
      threadId: run.threadId,
      after: run.checkpoint,
      limit: 10,
      maxEncodedBytes: 1_048_576,
    });
    assert.equal(page.records.length, 2, "the moved run keeps its claim and its journal");
  } finally {
    admin.close();
    await Promise.all(instances.map((instance) => instance.close()));
  }
}
