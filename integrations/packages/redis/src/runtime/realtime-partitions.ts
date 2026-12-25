/**
 * Drops the partitions whose events and leases have all expired, a few per append, so a channel
 * with a partition per user keeps no state of the users who are gone. An append names them in its
 * reply, and a script of their own then removes them, because a script may touch only the keys it
 * declares. That script looks at each partition again: one that was written to since stays.
 */
import { runScript, type RealtimeRedis } from "./realtime-layout.js";
import { common } from "./realtime-scripts.js";

/** How often an append that finds no retained bytes free drops partitions and tries again. */
const MAX_ROUNDS = 8;

/**
 * KEYS: partitions, expiry, removed, bytes, then events, meta and presence of each partition.
 * ARGV: now, then the partitions. A caller whose clock is ahead of the server's must not drop the
 * live events of others, so the earlier of the two times counts.
 */
const RETIRE_SCRIPT = `${common}
local time = redis.call('time')
local now = math.min(tonumber(ARGV[1]), time[1] * 1000 + math.floor(time[2] / 1000))
local function contents(events)
  local size, expires, last = 0, 0, nil
  local cursor = '-'
  while true do
    local batch = redis.call('xrange', events, cursor, '+', 'COUNT', 64)
    for _, entry in ipairs(batch) do
      size = size + tonumber(entry[2][2])
      expires = math.max(expires, tonumber(entry[2][4]))
      last = entry[1]
      cursor = '(' .. last
    end
    if #batch < 64 then return size, expires, last end
  end
end
for index = 2, #ARGV do
  local name = ARGV[index]
  local events, meta, presence = unpack(KEYS, index * 3 - 1, index * 3 + 1)
  local size, expires, last = contents(events)
  local latest = math.max(expires, leaseExpiry(presence))
  if latest > now then
    redis.call('zadd', KEYS[2], s(latest), name)
    if last then redis.call('hset', meta, 'x', s(expires)) end
  else
    local tail = tonumber(redis.call('hget', meta, 't') or (last and position(last)) or '0')
    if tail > tonumber(redis.call('get', KEYS[3]) or '0') then redis.call('set', KEYS[3], s(tail)) end
    if size > 0 then redis.call('decrby', KEYS[4], s(size)) end
    redis.call('del', events, meta, presence)
    redis.call('zrem', KEYS[2], name)
  end
  redis.call('srem', KEYS[1], name)
end
return {'ok'}
`;

/** Runs an append once. */
type Append = () => Promise<readonly unknown[]>;

/**
 * Runs an append and drops the partitions its reply names. An append refused for its bytes is run
 * again once the bytes of expired partitions are free.
 * @param redis - Provider context.
 * @param now - The append's clock time in milliseconds.
 * @param append - Runs the append script.
 * @returns The reply's status and values.
 */
export async function appendAndRetire(
  redis: RealtimeRedis,
  now: number,
  append: Append,
): Promise<readonly string[]> {
  for (let round = 1; ; round += 1) {
    const [status, value, message, named] = await append();
    const names = new Set(Array.isArray(named) ? named.map(String) : []);
    const refused = String(status) === "error";
    if (names.size > 0) {
      const retired = retirePartitions(redis, now, [...names]);
      // The event is stored; what was not dropped is named again by the next append.
      await (refused ? retired : retired.catch(() => undefined));
    }
    if (!refused || names.size === 0 || round === MAX_ROUNDS)
      return [String(status), String(value), String(message)];
  }
}

/** Drops partitions whose content has expired, and records when the others expire. */
async function retirePartitions(
  redis: RealtimeRedis,
  now: number,
  names: readonly string[],
): Promise<void> {
  const { keys } = redis;
  await runScript(
    redis,
    RETIRE_SCRIPT,
    [
      ...[keys.partitions, keys.expiry, keys.removed, keys.bytes],
      ...names.flatMap((name) => [keys.events(name), keys.meta(name), keys.presence(name)]),
    ],
    [now, ...names],
  );
}
