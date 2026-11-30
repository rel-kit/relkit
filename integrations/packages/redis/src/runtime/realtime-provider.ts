/**
 * The Redis realtime provider. Each partition keeps its retained events in its own stream, and
 * presence and idempotency receipts live under their own keys (`realtime-layout.ts`), so the cost
 * of an append does not grow with the rest of the profile and appends to different partitions
 * never retry against each other.
 */
import type { RealtimeProvider, WaitForChannelEvents } from "relkit/realtime/provider";
import { partitionKey } from "relkit/providers-local";
import { createRedisClient, type RedisProtocolClient } from "./client.js";
import { appendEvent, lookupReceipt, readEvents } from "./realtime-events.js";
import { readEpoch, realtimeKeys, type RealtimeRedis } from "./realtime-layout.js";
import { changePresence, readPresence } from "./realtime-presence.js";

export { REALTIME_LAYOUT_VERSION } from "./realtime-layout.js";

export interface RedisRealtimeProviderOptions {
  readonly url: string;
  readonly profile: string;
  readonly connectionTimeoutMs?: number;
}

export type RedisRealtimeProvider = RealtimeProvider & {
  ready(): Promise<void>;
  close(): Promise<void>;
};

export function createRedisRealtimeProvider(
  options: RedisRealtimeProviderOptions,
): RedisRealtimeProvider {
  // Waiting for events blocks on XREAD, which the HTTP protocol cannot do.
  if (/^https?:\/\//iu.test(options.url))
    throw new TypeError(
      "Redis realtime and agent state need a socket URL (redis:// or rediss://); an HTTP Redis URL only serves caches.",
    );
  const client = createRedisClient(options);
  let closed = false;
  const redis: RealtimeRedis = {
    keys: realtimeKeys(options.profile),
    connect: async (): Promise<RedisProtocolClient> => {
      if (closed) throw new Error("Redis realtime provider is closed.");
      if (!client.connected) await client.connect();
      return client;
    },
  };
  const provider: RedisRealtimeProvider = {
    capabilities: {
      replay: "retained",
      presenceScope: "shared",
      durability: "redis-configured",
    } as const,
    getEpoch: () => readEpoch(redis),
    append: (request) => appendEvent(redis, request),
    lookupAppendReceipt: (request) => lookupReceipt(redis, request),
    readAfter: (request) => readEvents(redis, request),
    waitAfter: (request: WaitForChannelEvents) => waitAfter(redis, options, request),
    readPresence: (request) => readPresence(redis, request),
    acquirePresence: (request) => changePresence(redis, { mode: "acquire", request }),
    renewPresence: (request) => changePresence(redis, { mode: "renew", request }),
    releasePresence: (request) => changePresence(redis, { mode: "release", request }),
    ready: async () => {
      if (!(await (await redis.connect()).ping()))
        throw new Error("Redis realtime readiness failed.");
      await readEpoch(redis);
    },
    close: async () => {
      closed = true;
      client.close();
    },
  };
  return Object.freeze(provider);
}

/**
 * Waits until the partition has an event after the checkpoint, a gap, the deadline or an abort.
 * It blocks on the partition's own stream on a connection of its own, and reads again at least
 * once a second, which is how it notices a gap that adds no entry.
 * @param redis - Provider context. @param options - Connection options. @param request - Wait.
 */
async function waitAfter(
  redis: RealtimeRedis,
  options: RedisRealtimeProviderOptions,
  request: WaitForChannelEvents,
): Promise<void> {
  const { deadlineMs, signal } = request;
  const stream = redis.keys.events(partitionKey(request));
  const ready = async () => {
    const page = await readEvents(redis, { ...request, limit: 1, maxEncodedBytes: 64 * 1024 });
    return page.gap !== undefined || page.events.length > 0;
  };
  let blocking: RedisProtocolClient | undefined;
  const abort = (): void => blocking?.close();
  signal.addEventListener("abort", abort, { once: true });
  try {
    while (!signal.aborted && Date.now() < deadlineMs) {
      try {
        if (await ready()) return;
        blocking ??= createRedisClient(options);
        if (!blocking.connected) await blocking.connect();
        const block = Math.min(1_000, Math.max(1, deadlineMs - Date.now()));
        const after = request.after === undefined ? "$" : `${request.after.sequence}-0`;
        await blocking.command("XREAD", [
          "BLOCK",
          String(block),
          "COUNT",
          "1",
          "STREAMS",
          stream,
          after,
        ]);
      } catch {
        if (signal.aborted) break;
        blocking?.close();
        blocking = undefined;
        await sleep(Math.min(250, Math.max(0, deadlineMs - Date.now())));
      }
    }
    if (signal.aborted) throw signal.reason;
  } finally {
    signal.removeEventListener("abort", abort);
    blocking?.close();
  }
}

/** Waits without blocking the event loop. @param milliseconds - Delay. @returns After the delay. */
function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
