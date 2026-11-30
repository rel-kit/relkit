// Realtime workload for the two-instance harness. One operation is what `trigger()` costs the
// provider: read the epoch, then append one event to a random partition. A level sets
// `partitions`, `retained` (events kept per partition, through the channel's `maxEvents`),
// `rate` (appends per second over both instances) and optionally `keyed` (each append carries an
// idempotency key) and `receipts` (idempotency receipts already held, as a day of keyed appends
// leaves them).
import { createRedisClient, createRedisRealtimeProvider } from "@relkit/redis/runtime";
import { createRealtimeProviderFromStore, emptyRealtimeState } from "relkit/providers-local";
import { createOperationId } from "relkit/realtime/operation-id";

const RETENTION_MS = 3_600_000;
const PAYLOAD = { text: "x".repeat(160), at: 0 };
const LIMITS = {
  maxEventBytes: 64 * 1024,
  maxRetainedBytes: 256 * 1024 * 1024,
  maxPartitions: 10_000,
  maxConnections: 10_000,
  maxPresenceMembers: 1_000,
};

/**
 * Fills the profile with the level's retained events and receipts before it is measured.
 * @param context - `{ url, profile, level }`.
 */
export async function prefill({ url, profile, level }) {
  if (level.prefill === "appends") return prefillByAppends({ url, profile, level });
  // The stored layout is one JSON value per profile, so build that value with the local
  // provider's own append logic in memory and write it once: replaying thousands of appends
  // through Redis would rewrite the whole value each time.
  let state = emptyRealtimeState();
  const memory = createRealtimeProviderFromStore({
    read: async () => state,
    update: async (change) => {
      const result = change(state);
      state = result.state;
      return result.value;
    },
  });
  await fill(
    memory,
    profile,
    { ...level, receipts: Math.min(1, level.receipts ?? 0) },
    state.providerEpoch,
  );
  // Copying the receipt index on every append is quadratic, so clone the one receipt instead.
  const [template] = Object.values(state.receipts);
  const receipts = { ...state.receipts };
  for (let index = 1; index < (level.receipts ?? 0); index += 1) {
    const operationId = createOperationId();
    receipts[operationId] = { ...template, receipt: { ...template.receipt, operationId } };
  }
  state = { ...state, receipts };
  const client = createRedisClient({ url });
  await client.connect();
  await client.set(`relkit:realtime:${encodeURIComponent(profile)}`, JSON.stringify(state));
  client.close();
}

/**
 * Fills through the Redis provider itself, for a layout where an append does not grow in cost.
 * @param context - `{ url, profile, level }`.
 */
async function prefillByAppends({ url, profile, level }) {
  const provider = createRedisRealtimeProvider({ url, profile });
  await provider.ready();
  await fill(provider, profile, level, await provider.getEpoch(), 32);
  await provider.close();
}

/**
 * Appends `retained` events to every partition and adds `receipts` keyed appends.
 * @param provider - Realtime provider. @param profile - Profile. @param level - Level.
 * @param epoch - Provider epoch. @param concurrency - Appends in flight.
 */
async function fill(provider, profile, level, epoch, concurrency = 1) {
  const jobs = [];
  for (let partition = 0; partition < level.partitions; partition += 1)
    for (let event = 0; event < level.retained; event += 1) jobs.push({ partition, keyed: false });
  for (let receipt = 0; receipt < (level.receipts ?? 0); receipt += 1)
    jobs.push({ partition: receipt % level.partitions, keyed: true });
  let next = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        await provider.append(request(profile, level, epoch, job.partition, job.keyed));
      }
    }),
  );
}

/**
 * Opens one instance's provider.
 * @param context - `{ url, profile, level, instance }`.
 * @returns The session the worker drives.
 */
export async function open({ url, profile, level }) {
  const provider = createRedisRealtimeProvider({ url, profile });
  await provider.ready();
  return {
    operate: async () => {
      const epoch = await provider.getEpoch();
      const partition = Math.floor(Math.random() * level.partitions);
      await provider.append(request(profile, level, epoch, partition, level.keyed === true));
    },
    close: () => provider.close(),
  };
}

/**
 * Builds one append as the dispatcher sends it.
 * @returns The append request.
 */
function request(profile, level, providerEpoch, partition, keyed) {
  const now = Date.now();
  const payload = { ...PAYLOAD, at: now };
  return {
    applicationId: "load",
    environment: "test",
    channelId: "load-channel",
    partition: `partition-${partition}`,
    profile,
    policyEpoch: "policy",
    providerEpoch,
    identityScope: "server",
    sessionEpoch: "server",
    event: "tick",
    payload,
    encodedBytes: JSON.stringify(payload).length + 40,
    occurredAt: new Date(now).toISOString(),
    retentionMs: RETENTION_MS,
    maxEvents: level.retained,
    limits: LIMITS,
    ...(keyed
      ? {
          operationId: createOperationId(),
          semanticDigest: `digest-${now}-${Math.random()}`,
          receiptExpiresAt: new Date(now + 86_400_000).toISOString(),
        }
      : {}),
  };
}
