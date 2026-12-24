// Checks of what the Redis realtime layout keeps of its partitions: expired ones leave no key and no
// retained byte behind, their bytes are free for the next append, and the partitions an earlier
// release listed in a set without an expiry are moved over or dropped a few at a time. Events that a
// server of that release removes beside this one are a gap, not a silent loss.
import { strict as assert } from "node:assert";
import { LIMITS, scope } from "./redis-realtime-layout-checks.mjs";

const EXPIRED = { retentionMs: 50 };
const READ = { limit: 100, maxEncodedBytes: 1_048_576 };

/**
 * Runs the checks.
 * @param api - `createRedisClient` and `createRedisRealtimeProvider` from `@relkit/redis/runtime`.
 * @param options - Server URL and a unique prefix.
 */
export async function checkRealtimePartitions(api, { url, prefix }) {
  await expiredPartitionsLeaveNoKeys(api, url, `${prefix}-no-keys`);
  await expiredBytesAreFree(api, url, `${prefix}-bytes`);
  await earlierPartitionsMoveOver(api, url, `${prefix}-earlier`);
  await earlierServerRemovesEvents(api, url, `${prefix}-beside`);
}

/** Opens a provider with a second client, and names the partitions of the profile. */
async function opened({ createRedisClient, createRedisRealtimeProvider }, url, profile) {
  const provider = createRedisRealtimeProvider({ url, profile });
  const admin = createRedisClient({ url });
  await Promise.all([provider.ready(), admin.connect()]);
  const epoch = await provider.getEpoch();
  const base = `relkit:realtime:v3:{${encodeURIComponent(profile)}}`;
  const read = (partition, after) =>
    provider.readAfter({ ...scope(profile, epoch, partition), ...READ, ...(after && { after }) });
  const append = (partition, { limits, ...overrides } = {}) =>
    provider.append({
      ...scope(profile, epoch, partition),
      event: "changed",
      payload: { partition },
      encodedBytes: 64,
      occurredAt: new Date().toISOString(),
      retentionMs: 300_000,
      maxEvents: 100,
      limits: { ...LIMITS, ...limits },
      ...overrides,
    });
  return {
    append,
    read,
    base,
    command: (name, ...args) => admin.command(name, args),
    close: async () => {
      admin.close();
      await provider.close();
    },
  };
}

const names = (prefix, count) => Array.from({ length: count }, (_, index) => `${prefix}${index}`);
const expire = () => new Promise((resolve) => setTimeout(resolve, 150));

/** A few appends drop every expired partition, and the byte count is that of what is left. */
export async function expiredPartitionsLeaveNoKeys(api, url, profile) {
  const redis = await opened(api, url, profile);
  try {
    for (const name of names("gone", 40)) await redis.append(name, EXPIRED);
    await expire();
    for (const name of names("kept", 8)) await redis.append(name);
    for (const kind of ["events", "meta"]) {
      const keys = await redis.command("KEYS", `${redis.base}:${kind}:*`);
      assert.equal(keys.length, 8, `${kind} of the live partitions alone`);
    }
    assert.equal(await redis.command("ZCARD", `${redis.base}:expiry`), 8);
    let bytes = 0;
    for (const key of await redis.command("KEYS", `${redis.base}:events:*`))
      for (const [, fields] of await redis.command("XRANGE", key, "-", "+"))
        bytes += Number(fields[1]);
    assert.equal(Number(await redis.command("GET", `${redis.base}:bytes`)), bytes);
  } finally {
    await redis.close();
  }
}

/** An append that finds the bytes taken by expired events drops them and is stored. */
export async function expiredBytesAreFree(api, url, profile) {
  const redis = await opened(api, url, profile);
  try {
    for (const name of names("gone", 20)) await redis.append(name, EXPIRED);
    const limits = { maxRetainedBytes: Number(await redis.command("GET", `${redis.base}:bytes`)) };
    await assert.rejects(redis.append("early", { limits }), /Retained channel capacity is full/u);
    await expire();
    await redis.append("late", { limits });
  } finally {
    await redis.close();
  }
}

/** During a rolling deploy an earlier server trims events and records only the newest sequence. */
export async function earlierServerRemovesEvents(api, url, profile) {
  const redis = await opened(api, url, profile);
  try {
    await redis.append("shared", { maxEvents: 2 });
    const { checkpoint } = await redis.read("shared");
    const [[events], [meta]] = await Promise.all(
      ["events", "meta"].map((kind) => redis.command("KEYS", `${redis.base}:${kind}:*`)),
    );
    const [[, fields]] = await redis.command("XRANGE", events, "-", "+");
    for (let write = 0; write < 4; write += 1) {
      const sequence = await redis.command("INCR", `${redis.base}:sequence`);
      await redis.command("XADD", events, `${sequence}-0`, ...fields);
      await redis.command("XTRIM", events, "MAXLEN", "=", "2");
      await redis.command("HSET", meta, "t", String(sequence));
    }

    assert.equal((await redis.read("shared", checkpoint)).gap, "expired", "after its appends");
    await redis.append("shared", { maxEvents: 2 });
    assert.equal((await redis.read("shared", checkpoint)).gap, "expired", "after one of ours");
  } finally {
    await redis.close();
  }
}

/** Partitions of an earlier release take no capacity, keep their events and answer their gaps. */
export async function earlierPartitionsMoveOver(api, url, profile) {
  const redis = await opened(api, url, profile);
  try {
    const [before, lost] = [
      (await redis.read("live")).checkpoint,
      (await redis.read("gone0")).checkpoint,
    ];
    await redis.append("live");
    for (const name of names("gone", 20)) await redis.append(name, EXPIRED);
    // As an earlier release left them: a set of names, and no time or removed sequence anywhere.
    const partitions = await redis.command("ZRANGE", `${redis.base}:expiry`, "0", "-1");
    await redis.command("SADD", `${redis.base}:partitions`, ...partitions);
    await redis.command("DEL", `${redis.base}:expiry`, `${redis.base}:removed`);
    for (const key of await redis.command("KEYS", `${redis.base}:meta:*`))
      await redis.command("HDEL", key, "x");
    await expire();

    const limits = { maxPartitions: 10 };
    for (const name of names("new", 6)) await redis.append(name, { limits });
    assert.equal(await redis.command("SCARD", `${redis.base}:partitions`), 0, "all are moved");
    assert.equal(await redis.command("ZCARD", `${redis.base}:expiry`), 7, "the live ones stay");
    const live = await redis.read("live", before);
    assert.deepEqual([live.gap, live.events.length], [undefined, 1], "a live one keeps its event");
    assert.equal((await redis.read("gone0", lost)).gap, "expired", "a dropped one is a gap");
  } finally {
    await redis.close();
  }
}
