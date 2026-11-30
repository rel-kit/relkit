// Realtime workload for the two-instance harness. One operation is what `trigger()` costs the
// provider: read the epoch, then append one event to a random partition. A level sets
// `partitions`, `retained` (events kept per partition, through the channel's `maxEvents`),
// `rate` (appends per second over both instances) and optionally `keyed` (each append carries an
// idempotency key) and `receipts` (idempotency receipts already held, as a day of keyed appends
// leaves them).
import { createRedisRealtimeProvider } from "@relkit/redis/runtime";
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
 * Fills the profile with the level's retained events and receipts through the provider itself:
 * on the stream layout an append costs the same however much the profile holds. (Measurement 1
 * wrote the one JSON value of layout version 2 directly; see the evidence.)
 * @param context - `{ url, profile, level }`.
 */
export async function prefill({ url, profile, level }) {
  const provider = createRedisRealtimeProvider({ url, profile });
  await provider.ready();
  await fill(provider, profile, level, await provider.getEpoch(), 64);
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
