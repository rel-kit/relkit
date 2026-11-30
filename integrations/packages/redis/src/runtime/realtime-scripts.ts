/**
 * Lua scripts of the Redis realtime layout. Each runs atomically on the server, so an append or a
 * presence change never reads, rewrites and retries a shared value: two writers on different
 * partitions touch different keys and wait only for Redis to run their script.
 *
 * Markers in a receipt template are raw control characters, which `JSON.stringify` never emits.
 */

/** Byte prefix of a stored lease: `<expires ms>|<expiresAt>|<order>|<lease JSON>`. */
export const LEASE_PATTERN = /^(\d+)\|([^|]*)\|(\d+)\|(.*)$/su;

const common = `
local function s(n) return string.format('%d', n) end
local function epoch(key, candidate)
  redis.call('set', key, candidate, 'NX')
  return redis.call('get', key)
end
`;

/**
 * KEYS: epoch, sequence, revision, bytes, partitions, events, meta, receipt.
 * ARGV: candidate epoch, now, partition, max partitions, max events, base bytes, max event bytes,
 * max retained bytes, expires ms, event data, keyed, receipt template, record prefix, receipt TTL.
 */
export const APPEND_SCRIPT = `${common}
local now = tonumber(ARGV[2])
if ARGV[11] == '1' then
  local prior = redis.call('get', KEYS[8])
  if prior then return {'duplicate', prior} end
end
local current = epoch(KEYS[1], ARGV[1])
if redis.call('sismember', KEYS[5], ARGV[3]) == 0
  and redis.call('scard', KEYS[5]) >= tonumber(ARGV[4]) then
  return {'error', 'REALTIME_PROVIDER_OVERLOADED', 'Realtime partition capacity is full.'}
end
local maxEvents = tonumber(ARGV[5])
local kept = redis.call('xlen', KEYS[6])
local remove = {}
local removedBytes = 0
local first = nil
local cursor = '-'
while kept > 0 and first == nil do
  local batch = redis.call('xrange', KEYS[6], cursor, '+', 'COUNT', 64)
  if #batch == 0 then break end
  for _, entry in ipairs(batch) do
    local fields = entry[2]
    if tonumber(fields[4]) <= now or kept + 1 > maxEvents then
      remove[#remove + 1] = entry[1]
      removedBytes = removedBytes + tonumber(fields[2])
      kept = kept - 1
      cursor = '(' .. entry[1]
    else
      first = entry[1]
      break
    end
  end
end
local sequence = tonumber(redis.call('get', KEYS[2]) or '0') + 1
local historyStart = sequence
if first then historyStart = tonumber(string.match(first, '^(%d+)')) end
local eventBytes = tonumber(ARGV[6]) + #current + #s(sequence) + #s(historyStart)
if eventBytes > tonumber(ARGV[7]) then
  return {'error', 'REALTIME_EVENT_TOO_LARGE', 'Channel event is too large.'}
end
local retained = tonumber(redis.call('get', KEYS[4]) or '0') - removedBytes + eventBytes
if retained > tonumber(ARGV[8]) then
  return {'error', 'REALTIME_PROVIDER_OVERLOADED', 'Retained channel capacity is full.'}
end
for index = 1, #remove, 256 do
  redis.call('xdel', KEYS[6], unpack(remove, index, math.min(index + 255, #remove)))
end
redis.call('set', KEYS[2], s(sequence))
redis.call('xadd', KEYS[6], s(sequence) .. '-0', 'b', s(eventBytes), 'x', ARGV[9], 'd', ARGV[10])
redis.call('set', KEYS[4], s(retained))
redis.call('sadd', KEYS[5], ARGV[3])
redis.call('hset', KEYS[7], 't', s(sequence))
redis.call('incr', KEYS[3])
local receipt = string.gsub(ARGV[12], '\\1E\\1', current)
receipt = string.gsub(receipt, '\\1S\\1', s(sequence))
receipt = string.gsub(receipt, '\\1H\\1', s(historyStart))
if ARGV[11] == '1' then
  redis.call('set', KEYS[8], ARGV[13] .. receipt .. '}', 'PX', ARGV[14])
end
return {'ok', receipt}
`;

/**
 * KEYS: epoch, sequence, events, meta. ARGV: candidate epoch, now, after sequence or '', limit.
 * Returns the epoch, the sequence, the partition's tail and history start, the first and newest
 * retained entries and the entries after the checkpoint.
 */
export const READ_SCRIPT = `${common}
local now = tonumber(ARGV[2])
local current = epoch(KEYS[1], ARGV[1])
local sequence = redis.call('get', KEYS[2]) or '0'
local first = false
local cursor = '-'
while not first do
  local batch = redis.call('xrange', KEYS[3], cursor, '+', 'COUNT', 64)
  for _, entry in ipairs(batch) do
    if tonumber(entry[2][4]) > now then first = entry break end
    cursor = '(' .. entry[1]
  end
  if #batch < 64 then break end
end
local newest = redis.call('xrevrange', KEYS[3], '+', '-', 'COUNT', 1)[1] or false
local page = {}
if ARGV[3] ~= '' then
  page = redis.call('xrange', KEYS[3], '(' .. ARGV[3] .. '-0', '+', 'COUNT', tonumber(ARGV[4]))
end
local meta = redis.call('hmget', KEYS[4], 't', 'h')
return {current, sequence, meta[1] or false, meta[2] or false, first, newest, page}
`;

/**
 * KEYS: epoch, sequence, revision, partitions, meta, presence, leases.
 * ARGV: candidate epoch, now, mode (acquire, renew or release), lease ID, expires ms, expiresAt,
 * lease JSON, max connections, partition.
 */
export const PRESENCE_SCRIPT = `${common}
local now = tonumber(ARGV[2])
epoch(KEYS[1], ARGV[1])
local mode = ARGV[3]
local id = ARGV[4]
local all = redis.call('hgetall', KEYS[6])
local active = {}
local expired = {}
for index = 1, #all, 2 do
  if tonumber(string.match(all[index + 1], '^(%d+)|')) > now then
    active[all[index]] = all[index + 1]
  else
    expired[#expired + 1] = all[index]
  end
end
if mode == 'renew' and not active[id] then return {'error', 'Presence lease does not exist.'} end
if mode ~= 'release' then
  local score = redis.call('zscore', KEYS[7], id)
  local existing = score and tonumber(score) > now
  if not existing and redis.call('zcount', KEYS[7], '(' .. ARGV[2], '+inf') >= tonumber(ARGV[8]) then
    return {'error', 'PRESENCE_CAPACITY_EXCEEDED'}
  end
end
for _, field in ipairs(expired) do redis.call('hdel', KEYS[6], field) end
local revision = redis.call('incr', KEYS[3])
if mode == 'acquire' then
  redis.call('hset', KEYS[6], id, ARGV[5] .. '|' .. ARGV[6] .. '|' .. revision .. '|' .. ARGV[7])
  redis.call('zadd', KEYS[7], ARGV[5], id)
elseif mode == 'renew' then
  local order, lease = string.match(active[id], '^%d+|[^|]*|(%d+)|(.*)$')
  redis.call('hset', KEYS[6], id, ARGV[5] .. '|' .. ARGV[6] .. '|' .. order .. '|' .. lease)
  redis.call('zadd', KEYS[7], ARGV[5], id)
else
  redis.call('hdel', KEYS[6], id)
  redis.call('zrem', KEYS[7], id)
end
redis.call('zremrangebyscore', KEYS[7], '-inf', ARGV[2])
redis.call('sadd', KEYS[4], ARGV[9])
redis.call('hsetnx', KEYS[5], 'h', s(tonumber(redis.call('get', KEYS[2]) or '0') + 1))
return {'ok', revision, redis.call('hgetall', KEYS[6])}
`;

/** KEYS: revision, presence. Reads leases and the revision without writing anything. */
export const READ_PRESENCE_SCRIPT = `
return {redis.call('get', KEYS[1]) or '0', redis.call('hgetall', KEYS[2])}
`;
