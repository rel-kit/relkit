/**
 * Lua scripts of the Redis realtime layout. Each runs atomically on the server, so an append or a
 * presence change never reads, rewrites and retries a shared value: two writers on different
 * partitions touch different keys and wait only for Redis to run their script.
 *
 * Markers in a receipt template are raw control characters, which `JSON.stringify` never emits.
 */

/** Byte prefix of a stored lease: `<expires ms>|<expiresAt>|<order>|<lease JSON>`. */
export const LEASE_PATTERN = /^(\d+)\|([^|]*)\|(\d+)\|(.*)$/su;

/** Lua helpers every script starts with. */
export const common = `
local function s(n) return string.format('%d', n) end
local function epoch(key, candidate)
  redis.call('set', key, candidate, 'NX')
  return redis.call('get', key)
end
local function position(id) return tonumber(string.match(id, '^(%d+)')) end
-- Where the partition's history starts: after its last removed or expired event. The sequence is
-- shared by every channel, so the numbers between two events of a partition are not lost history.
-- An earlier release removes events and writes 't' alone, so 'l' holds only while 'v' equals 't'.
-- A partition with no meta may be one that was dropped, so it starts after the last dropped event.
local function historyStart(meta, removed, gone, first)
  if gone then return position(gone) + 1 end
  local stored = redis.call('hmget', meta, 't', 'l', 'v')
  if stored[2] and stored[3] == stored[1] then return tonumber(stored[2]) + 1 end
  if not stored[1] then return tonumber(redis.call('get', removed) or '0') + 1 end
  if first then return position(first) end
  return tonumber(stored[1]) + 1
end
local function leaseExpiry(presence)
  local latest = 0
  for _, value in ipairs(redis.call('hvals', presence)) do
    latest = math.max(latest, tonumber(string.match(value, '^(%d+)|')))
  end
  return latest
end
`;

/**
 * KEYS: epoch, sequence, revision, bytes, partitions, events, meta, receipt, expiry, removed.
 * ARGV: candidate epoch, now, partition, max partitions, max events, base bytes, max event bytes,
 * max retained bytes, expires ms, event data, keyed, receipt template, record prefix, receipt TTL.
 * A reply but a duplicate's ends with the names of a few partitions for `RETIRE_SCRIPT`.
 */
export const APPEND_SCRIPT = `${common}
local now = tonumber(ARGV[2])
if ARGV[11] == '1' then
  local prior = redis.call('get', KEYS[8])
  if prior then return {'duplicate', prior} end
end
local function retirable(limit)
  local names = redis.call('zrangebyscore', KEYS[9], '-inf', ARGV[2], 'LIMIT', 0, limit)
  for _, name in ipairs(redis.call('srandmember', KEYS[5], limit)) do names[#names + 1] = name end
  return names
end
local current = epoch(KEYS[1], ARGV[1])
local live = tonumber(redis.call('zscore', KEYS[9], ARGV[3]) or '0') > now
  or redis.call('sismember', KEYS[5], ARGV[3]) == 1
if not live and redis.call('zcount', KEYS[9], '(' .. ARGV[2], '+inf') >= tonumber(ARGV[4]) then
  return {'error', 'REALTIME_PROVIDER_OVERLOADED', 'Realtime partition capacity is full.', {}}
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
local start = historyStart(KEYS[7], KEYS[10], remove[#remove], first)
local eventBytes = tonumber(ARGV[6]) + #current + #s(sequence) + #s(start)
if eventBytes > tonumber(ARGV[7]) then
  return {'error', 'REALTIME_EVENT_TOO_LARGE', 'Channel event is too large.', {}}
end
local retained = tonumber(redis.call('get', KEYS[4]) or '0') - removedBytes + eventBytes
if retained > tonumber(ARGV[8]) then
  return {'error', 'REALTIME_PROVIDER_OVERLOADED', 'Retained channel capacity is full.', retirable(64)}
end
for index = 1, #remove, 256 do
  redis.call('xdel', KEYS[6], unpack(remove, index, math.min(index + 255, #remove)))
end
redis.call('set', KEYS[2], s(sequence))
redis.call('xadd', KEYS[6], s(sequence) .. '-0', 'b', s(eventBytes), 'x', ARGV[9], 'd', ARGV[10])
redis.call('set', KEYS[4], s(retained))
local expires = math.max(tonumber(redis.call('hget', KEYS[7], 'x') or '0'), tonumber(ARGV[9]))
redis.call('hset', KEYS[7], 't', s(sequence), 'v', s(sequence), 'l', s(start - 1),
  'x', s(expires))
local score = tonumber(redis.call('zscore', KEYS[9], ARGV[3]) or '0')
redis.call('zadd', KEYS[9], s(math.max(score, expires)), ARGV[3])
redis.call('incr', KEYS[3])
local receipt = string.gsub(ARGV[12], '\\1E\\1', current)
receipt = string.gsub(receipt, '\\1S\\1', s(sequence))
receipt = string.gsub(receipt, '\\1H\\1', s(start))
if ARGV[11] == '1' then
  redis.call('set', KEYS[8], ARGV[13] .. receipt .. '}', 'PX', ARGV[14])
end
return {'ok', receipt, '', retirable(8)}
`;

/**
 * KEYS: epoch, sequence, events, meta, removed.
 * ARGV: candidate epoch, now, after sequence or '', limit.
 * Returns the epoch, the sequence, the partition's history start, its newest entry, the entries
 * after the checkpoint and whether the partition has an unexpired event.
 */
export const READ_SCRIPT = `${common}
local now = tonumber(ARGV[2])
local current = epoch(KEYS[1], ARGV[1])
local sequence = redis.call('get', KEYS[2]) or '0'
local first = false
local gone = false
local cursor = '-'
while not first do
  local batch = redis.call('xrange', KEYS[3], cursor, '+', 'COUNT', 64)
  for _, entry in ipairs(batch) do
    if tonumber(entry[2][4]) > now then first = entry[1] break end
    gone = entry[1]
    cursor = '(' .. gone
  end
  if #batch < 64 then break end
end
local newest = redis.call('xrevrange', KEYS[3], '+', '-', 'COUNT', 1)[1] or false
local page = {}
if ARGV[3] ~= '' then
  page = redis.call('xrange', KEYS[3], '(' .. ARGV[3] .. '-0', '+', 'COUNT', tonumber(ARGV[4]))
end
return {current, sequence, s(historyStart(KEYS[4], KEYS[5], gone, first)), newest, page, first and 1 or 0}
`;

/**
 * KEYS: epoch, revision, expiry, presence, leases, meta.
 * ARGV: candidate epoch, now, mode (acquire, renew or release), lease ID, expires ms, expiresAt,
 * lease JSON, max connections, partition.
 */
export const PRESENCE_SCRIPT = `${common}
local now = tonumber(ARGV[2])
epoch(KEYS[1], ARGV[1])
local mode = ARGV[3]
local id = ARGV[4]
local all = redis.call('hgetall', KEYS[4])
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
  local score = redis.call('zscore', KEYS[5], id)
  local existing = score and tonumber(score) > now
  if not existing and redis.call('zcount', KEYS[5], '(' .. ARGV[2], '+inf') >= tonumber(ARGV[8]) then
    return {'error', 'PRESENCE_CAPACITY_EXCEEDED'}
  end
end
for _, field in ipairs(expired) do redis.call('hdel', KEYS[4], field) end
local revision = redis.call('incr', KEYS[2])
if mode == 'acquire' then
  redis.call('hset', KEYS[4], id, ARGV[5] .. '|' .. ARGV[6] .. '|' .. revision .. '|' .. ARGV[7])
  redis.call('zadd', KEYS[5], ARGV[5], id)
elseif mode == 'renew' then
  local order, lease = string.match(active[id], '^%d+|[^|]*|(%d+)|(.*)$')
  redis.call('hset', KEYS[4], id, ARGV[5] .. '|' .. ARGV[6] .. '|' .. order .. '|' .. lease)
  redis.call('zadd', KEYS[5], ARGV[5], id)
else
  redis.call('hdel', KEYS[4], id)
  redis.call('zrem', KEYS[5], id)
end
redis.call('zremrangebyscore', KEYS[5], '-inf', ARGV[2])
local expires = math.max(tonumber(redis.call('hget', KEYS[6], 'x') or '0'), leaseExpiry(KEYS[4]))
if expires > 0 then
  redis.call('zadd', KEYS[3], s(expires), ARGV[9])
else
  redis.call('zrem', KEYS[3], ARGV[9])
end
return {'ok', revision, redis.call('hgetall', KEYS[4])}
`;

/** KEYS: revision, presence. Reads leases and the revision without writing anything. */
export const READ_PRESENCE_SCRIPT = `
return {redis.call('get', KEYS[1]) or '0', redis.call('hgetall', KEYS[2])}
`;
