/**
 * The stored layout of Redis agent state, version 2. Every key of a profile shares one hash tag,
 * so a script may touch several of them on a Redis cluster:
 *
 * - `meta`: the provider epoch, as JSON.
 * - `thread:<thread key>`: one thread (its runs, messages, journal, controls and claims), as JSON.
 * - `<kind>:<operation key>`: one receipt, as JSON. `create-receipt` keeps the thread a create
 *   request made; `run-receipt`, `control-receipt` and `continuation-receipt` expire with their
 *   idempotency window.
 * - `owner:<scope key>`: the set of a principal's thread keys, which thread lists read.
 * - `counts`: a hash of what admission checks count over every thread: `active` runs, `pending`
 *   controls, the stored `bytes` of the threads, and per principal its active runs (`oa:<scope
 *   key>`) and its threads (`ot:<scope key>`).
 * - `notify:<thread key>`: a short stream with one entry per change of the thread, which waiting
 *   readers block on.
 *
 * Version 1 kept the whole profile in one JSON value under `relkit:agent-state:<profile>`; the first
 * instance that starts on such a profile moves it to version 2 with its epoch (`migrateLegacy`).
 */
import type { LocalAgentThread } from "relkit/providers-local";
import { threadActiveRuns, threadPendingControls } from "relkit/providers-local";

export const AGENT_STATE_LAYOUT_VERSION = 2;

/** The receipt indexes of the state, each stored as keys of their own. */
export const RECEIPT_KINDS = [
  "createReceipts",
  "runReceipts",
  "controlReceipts",
  "continuationReceipts",
] as const;
export type ReceiptKind = (typeof RECEIPT_KINDS)[number];
export type EntryKind = "threads" | ReceiptKind;

const KEY_SEGMENT: Readonly<Record<EntryKind, string>> = {
  threads: "thread",
  createReceipts: "create-receipt",
  runReceipts: "run-receipt",
  controlReceipts: "control-receipt",
  continuationReceipts: "continuation-receipt",
};

/** Keys of one profile. */
export interface AgentStateKeys {
  readonly legacy: string;
  readonly legacyNotifications: string;
  readonly meta: string;
  readonly counts: string;
  readonly migration: string;
  readonly entry: (kind: EntryKind, storageKey: string) => string;
  readonly owner: (scopeKey: string) => string;
  readonly notify: (threadKey: string) => string;
}

/**
 * Names the keys of a profile.
 * @param profile - Agent-state profile. @returns Its keys.
 */
export function agentStateKeys(profile: string): AgentStateKeys {
  const encoded = encodeURIComponent(profile);
  const base = `relkit:agent-state:v${AGENT_STATE_LAYOUT_VERSION}:{${encoded}}`;
  return {
    legacy: `relkit:agent-state:${encoded}`,
    legacyNotifications: `relkit:agent-state:${encoded}:notifications`,
    meta: `${base}:meta`,
    counts: `${base}:counts`,
    migration: `${base}:migration`,
    entry: (kind, storageKey) => `${base}:${KEY_SEGMENT[kind]}:${encodeURIComponent(storageKey)}`,
    owner: (scopeKey) => `${base}:owner:${encodeURIComponent(scopeKey)}`,
    notify: (threadKey) => `${base}:notify:${encodeURIComponent(threadKey)}`,
  };
}

/** Field of `counts` holding a principal's active runs. */
export const ownerActiveField = (scopeKey: string): string => `oa:${scopeKey}`;
/** Field of `counts` holding a principal's threads. */
export const ownerThreadsField = (scopeKey: string): string => `ot:${scopeKey}`;

/** What one stored thread adds to `counts`. */
export interface ThreadCounts {
  readonly active: number;
  readonly pending: number;
  readonly bytes: number;
}

/**
 * Measures what a stored thread adds to `counts`.
 * @param thread - Thread, or undefined when absent. @param raw - Its stored JSON.
 * @returns Its counts.
 */
export function threadCounts(
  thread: LocalAgentThread | undefined,
  raw: string | null,
): ThreadCounts {
  if (thread === undefined) return { active: 0, pending: 0, bytes: 0 };
  return {
    active: threadActiveRuns(thread),
    pending: threadPendingControls(thread),
    bytes: raw === null ? 0 : utf8Length(raw),
  };
}

/** Bytes of a string in UTF-8. @param value - Text. @returns Its length. */
export function utf8Length(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

/**
 * SHA-1 of a stored value, as Redis' `redis.sha1hex` returns it.
 * @param value - Stored text. @returns Lowercase hex digest.
 */
export async function sha1(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Reads the stored values of `KEYS` but the last, and the fields `ARGV` of the `counts` hash, the
 * last key, in one atomic step. Absent keys and fields read as nil.
 */
export const LOAD_SCRIPT = [
  "local out = {}",
  "for index = 1, #KEYS - 1 do out[index] = redis.call('get', KEYS[index]) end",
  "if #ARGV > 0 then out[#KEYS] = redis.call('hmget', KEYS[#KEYS], unpack(ARGV))",
  "else out[#KEYS] = {} end",
  "return out",
].join("\n");

/**
 * Commits one update if what it read is unchanged. `ARGV[1]` is the plan as JSON, with key
 * indexes into `KEYS` and value indexes into `ARGV`:
 *
 * - `c`: `[key, sha1]` pairs the update read; an empty digest means the key was absent;
 * - `h`: `[field, value]` pairs of `counts` the update read, which must be unchanged;
 * - `b`: `[field, max]` pairs of `counts` with a limit, which must be at most `max` (the limit
 *   less the update's increase);
 * - `s`: `[key, value, expireAtMs]` to set, with `"0"` for no expiry; an expiry already past
 *   deletes the key instead;
 * - `d`: keys to delete; `i`: `[field, delta]` increments of `counts`;
 * - `a`: `[key, member]` set additions; `x`: streams to notify.
 *
 * Returns 1 when committed and 0 when another update changed what this one read.
 */
export const COMMIT_SCRIPT = [
  "local plan = cjson.decode(ARGV[1])",
  "local counts = KEYS[plan.n]",
  "for _, item in ipairs(plan.c) do",
  "  local value = redis.call('get', KEYS[item[1]])",
  "  if item[2] == '' then",
  "    if value then return 0 end",
  "  elseif (not value) or redis.sha1hex(value) ~= item[2] then return 0 end",
  "end",
  "for _, item in ipairs(plan.h) do",
  "  if tonumber(redis.call('hget', counts, item[1]) or '0') ~= tonumber(item[2]) then return 0 end",
  "end",
  "for _, item in ipairs(plan.b) do",
  "  if tonumber(redis.call('hget', counts, item[1]) or '0') > tonumber(item[2]) then return 0 end",
  "end",
  "local time = redis.call('time')",
  "local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)",
  "for _, item in ipairs(plan.s) do",
  "  local at = tonumber(item[3])",
  "  if at == 0 then redis.call('set', KEYS[item[1]], ARGV[item[2]])",
  "  elseif at > now then redis.call('set', KEYS[item[1]], ARGV[item[2]], 'PXAT', item[3])",
  "  else redis.call('del', KEYS[item[1]]) end",
  "end",
  "for _, key in ipairs(plan.d) do redis.call('del', KEYS[key]) end",
  "for _, item in ipairs(plan.i) do redis.call('hincrby', counts, item[1], item[2]) end",
  "for _, item in ipairs(plan.a) do redis.call('sadd', KEYS[item[1]], ARGV[item[2]]) end",
  "for _, key in ipairs(plan.x) do",
  "  redis.call('xadd', KEYS[key], 'MAXLEN', '~', '100', '*', 'changed', '1')",
  "end",
  "return 1",
].join("\n");
