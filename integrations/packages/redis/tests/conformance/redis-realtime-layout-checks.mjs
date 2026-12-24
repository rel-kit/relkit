// Checks of the Redis realtime stored layout (task 6.2 of measure-core-and-promote-realtime):
// appends to different partitions do not retry against each other, and a subscriber whose
// checkpoint comes from the layout of one JSON value per profile receives a gap. So does one whose
// partition was written before partitions recorded the last event they removed.
import { strict as assert } from "node:assert";
import { emptyRealtimeState } from "relkit/providers-local";

/** The limits the checks append with. */
export const LIMITS = {
  maxEventBytes: 65_536,
  maxRetainedBytes: 16_777_216,
  maxPartitions: 100,
  maxConnections: 100,
  maxPresenceMembers: 100,
};

/**
 * Runs the checks.
 * @param api - `createRedisClient` and `createRedisRealtimeProvider` from `@relkit/redis/runtime`.
 * @param options - Server URL and a unique prefix.
 */
export async function checkRealtimeLayout(api, { url, prefix }) {
  await appendsDoNotRetry(api, url, `${prefix}-no-retry`);
  await previousLayoutIsGap(api, url, `${prefix}-previous-layout`);
  await unknownHistoryIsGap(api, url, `${prefix}-unknown-history`);
}

/** The scope of a partition of the channel `orders`. */
export function scope(profile, providerEpoch, partition) {
  return {
    applicationId: "relkit-conformance",
    environment: "test",
    profile,
    providerEpoch,
    channelId: "orders",
    partition,
    identityScope: "owner",
    sessionEpoch: "session",
    policyEpoch: "policy",
  };
}

/**
 * Two instances append at once to ten partitions; Redis runs exactly one script per append.
 * A layout that rewrites one value per profile retries every append that lost a race.
 */
export async function appendsDoNotRetry(
  { createRedisClient, createRedisRealtimeProvider },
  url,
  profile,
) {
  const instances = [
    createRedisRealtimeProvider({ url, profile }),
    createRedisRealtimeProvider({ url, profile }),
  ];
  await Promise.all(instances.map((instance) => instance.ready()));
  const admin = createRedisClient({ url });
  await admin.connect();
  try {
    const epoch = await instances[0].getEpoch();
    const appends = [];
    for (let partition = 0; partition < 10; partition += 1)
      for (let index = 0; index < 10; index += 1)
        for (const instance of instances) appends.push({ instance, partition: `p${partition}` });
    const before = await scriptCalls(admin);
    await Promise.all(
      appends.map(({ instance, partition }) =>
        instance.append({
          ...scope(profile, epoch, partition),
          event: "changed",
          payload: { partition },
          encodedBytes: 64,
          occurredAt: new Date().toISOString(),
          retentionMs: 300_000,
          maxEvents: 100,
          limits: LIMITS,
        }),
      ),
    );
    const calls = (await scriptCalls(admin)) - before;
    assert.equal(calls, appends.length, "one script per append: no append retried");
    for (let partition = 0; partition < 10; partition += 1) {
      const start = await instances[1].readAfter({
        ...scope(profile, epoch, `p${partition}`),
        limit: 1,
        maxEncodedBytes: 65_536,
      });
      const page = await instances[1].readAfter({
        ...scope(profile, epoch, `p${partition}`),
        after: { ...start.checkpoint, sequence: String(Number(start.checkpoint.historyStart) - 1) },
        limit: 100,
        maxEncodedBytes: 1_048_576,
      });
      assert.equal(page.events.length, 20, `partition p${partition} holds all of its appends`);
    }
  } finally {
    admin.close();
    await Promise.all(instances.map((instance) => instance.close()));
  }
}

/** Counts the scripts Redis has run, from `INFO commandstats`. */
async function scriptCalls(client) {
  const info = String(await client.command("INFO", ["commandstats"]));
  let calls = 0;
  for (const match of info.matchAll(/cmdstat_(?:eval|evalsha):calls=(\d+)/gu))
    calls += Number(match[1]);
  return calls;
}

/**
 * State written by the previous layout (one JSON value per profile) is not read: its checkpoint
 * names an epoch the stream layout never had, so replay stops with `provider-reset`.
 */
export async function previousLayoutIsGap(
  { createRedisClient, createRedisRealtimeProvider },
  url,
  profile,
) {
  const previousEpoch = "previous-layout-epoch";
  const admin = createRedisClient({ url });
  await admin.connect();
  await admin.set(
    `relkit:realtime:${encodeURIComponent(profile)}`,
    JSON.stringify(emptyRealtimeState(previousEpoch)),
  );
  admin.close();
  const provider = createRedisRealtimeProvider({ url, profile });
  await provider.ready();
  try {
    const subscriber = scope(profile, previousEpoch, "one");
    const checkpoint = {
      ...subscriber,
      sequence: "0",
      historyStart: "1",
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    };
    const page = await provider.readAfter({
      ...subscriber,
      after: checkpoint,
      limit: 10,
      maxEncodedBytes: 65_536,
    });
    assert.equal(page.gap, "provider-reset", "a checkpoint of the previous layout is a gap");
    assert.equal(page.events.length, 0);
    assert.notEqual(
      await provider.getEpoch(),
      previousEpoch,
      "the stream layout has its own epoch",
    );
  } finally {
    await provider.close();
  }
}

/**
 * A partition written by an earlier release does not record whether it removed events, so a
 * checkpoint before its first retained event is a gap rather than a replay with a hole.
 */
export async function unknownHistoryIsGap(
  { createRedisClient, createRedisRealtimeProvider },
  url,
  profile,
) {
  const provider = createRedisRealtimeProvider({ url, profile });
  const admin = createRedisClient({ url });
  await Promise.all([provider.ready(), admin.connect()]);
  try {
    const subscriber = scope(profile, await provider.getEpoch(), "one");
    const read = { limit: 10, maxEncodedBytes: 65_536 };
    const before = await provider.readAfter({ ...subscriber, ...read });
    const append = () =>
      provider.append({
        ...subscriber,
        event: "changed",
        payload: {},
        encodedBytes: 64,
        occurredAt: new Date().toISOString(),
        retentionMs: 300_000,
        maxEvents: 1,
        limits: LIMITS,
      });
    await append();
    await append();
    const metaKeys = await admin.command("KEYS", [`*${encodeURIComponent(profile)}*:meta:*`]);
    assert.equal(metaKeys.length, 1);
    await admin.command("HDEL", [metaKeys[0], "l"]);
    const page = await provider.readAfter({ ...subscriber, ...read, after: before.checkpoint });
    assert.equal(page.gap, "expired", "an unrecorded removal is a gap");
  } finally {
    admin.close();
    await provider.close();
  }
}
