/**
 * The stored layout of Redis realtime, version 3. Every key of a profile shares one hash tag, so a
 * script may touch several of them on a Redis cluster:
 *
 * - `epoch`, `sequence`, `revision`, `bytes`: the provider epoch, the last event sequence, the
 *   presence and append revision, and the retained bytes of the profile.
 * - `partitions`: the set of partitions, which `maxPartitions` bounds.
 * - `events:<partition>`: a stream of the partition's retained events; an entry's ID is its
 *   sequence, and its fields are its encoded bytes (`b`), its expiry (`x`) and its data (`d`).
 * - `meta:<partition>`: the partition's last sequence (`t`) and, for a partition that only ever
 *   held presence, its history start (`h`).
 * - `presence:<partition>` and `leases`: the partition's leases, and every lease's expiry for the
 *   connection capacity.
 * - `receipt:<operation ID>`: an idempotency receipt, which expires with its window.
 *
 * Version 2 kept the whole profile in one JSON value under `relkit:realtime:<profile>`. Version 3
 * starts with a new epoch, so a checkpoint from version 2 is a `provider-reset` gap.
 */
import type { RedisProtocolClient } from "./client.js";

export const REALTIME_LAYOUT_VERSION = 3;

/** Keys of one profile. */
export interface RealtimeKeys {
  readonly epoch: string;
  readonly sequence: string;
  readonly revision: string;
  readonly bytes: string;
  readonly partitions: string;
  readonly leases: string;
  readonly events: (partition: string) => string;
  readonly meta: (partition: string) => string;
  readonly presence: (partition: string) => string;
  readonly receipt: (operationId: string) => string;
}

/**
 * Names the keys of a profile.
 * @param profile - Realtime profile. @returns Its keys.
 */
export function realtimeKeys(profile: string): RealtimeKeys {
  const base = `relkit:realtime:v${REALTIME_LAYOUT_VERSION}:{${encodeURIComponent(profile)}}`;
  return {
    epoch: `${base}:epoch`,
    sequence: `${base}:sequence`,
    revision: `${base}:revision`,
    bytes: `${base}:bytes`,
    partitions: `${base}:partitions`,
    leases: `${base}:leases`,
    events: (partition) => `${base}:events:${partition}`,
    meta: (partition) => `${base}:meta:${partition}`,
    presence: (partition) => `${base}:presence:${partition}`,
    receipt: (operationId) => `${base}:receipt:${operationId}`,
  };
}

/** What the operations of the provider share. */
export interface RealtimeRedis {
  readonly keys: RealtimeKeys;
  /** Connects lazily and returns the shared client. */
  readonly connect: () => Promise<RedisProtocolClient>;
}

/**
 * Runs a script with its keys and arguments.
 * @param redis - Provider context. @param script - Lua source.
 * @param keys - Keys. @param args - Arguments. @returns The script's reply.
 */
export async function runScript(
  redis: RealtimeRedis,
  script: string,
  keys: readonly string[],
  args: readonly (string | number)[],
): Promise<unknown[]> {
  const client = await redis.connect();
  const reply = await client.command("EVAL", [
    script,
    String(keys.length),
    ...keys,
    ...args.map(String),
  ]);
  if (!Array.isArray(reply)) throw new Error("Redis realtime script returned an invalid reply.");
  return reply;
}

/**
 * Reads the epoch, creating it on first use or after Redis lost the profile's state.
 * @param redis - Provider context. @returns The provider epoch.
 */
export async function readEpoch(redis: RealtimeRedis): Promise<string> {
  const client = await redis.connect();
  const current = await client.get(redis.keys.epoch);
  if (current !== null) return current;
  await client.command("SET", [redis.keys.epoch, crypto.randomUUID(), "NX"]);
  const created = await client.get(redis.keys.epoch);
  if (created === null) throw new Error("Redis realtime epoch initialization failed.");
  return created;
}

/** A stream entry as Redis returns it: `[id, [field, value, ...]]`. */
export type StreamEntry = readonly [string, readonly string[]];

/** One retained event decoded from its stream entry. */
export interface DecodedEvent {
  readonly sequence: number;
  readonly encodedBytes: number;
  readonly expiresMs: number;
  readonly event: string;
  readonly payload: unknown;
  readonly createdAt: string;
  readonly expiresAt: string;
}

/**
 * Decodes a stream entry.
 * @param entry - Entry from XRANGE. @returns The event.
 */
export function decodeEntry(entry: StreamEntry): DecodedEvent {
  const [id, fields] = entry;
  const data = JSON.parse(String(fields[5])) as Omit<
    DecodedEvent,
    "sequence" | "encodedBytes" | "expiresMs"
  >;
  return {
    ...data,
    sequence: Number(String(id).split("-")[0]),
    encodedBytes: Number(fields[1]),
    expiresMs: Number(fields[3]),
  };
}
