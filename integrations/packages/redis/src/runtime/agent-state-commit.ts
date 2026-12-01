/** Writes what an update changed on layout version 2, if what it read still holds. */
import type { LocalAgentState, LocalAgentThread } from "relkit/providers-local";
import {
  COMMIT_SCRIPT,
  ownerActiveField,
  ownerThreadsField,
  sha1,
  threadCounts,
  type EntryKind,
} from "./agent-state-layout.js";
import {
  ENTRY_KINDS,
  id,
  type AgentStateStoreContext,
  type Base,
  type Snapshot,
} from "./agent-state-call.js";

/**
 * Writes what an update changed, if what it read is unchanged.
 * @returns Whether the update was committed.
 */
export async function commit(
  context: AgentStateStoreContext,
  snapshot: Snapshot,
  base: Base,
  next: LocalAgentState,
  reads: ReadonlySet<string>,
  bounds: ReadonlyMap<string, number>,
): Promise<boolean> {
  const keys: string[] = [];
  const keyIndex = (key: string) => keys.push(key);
  const values: string[] = [];
  const valueIndex = (value: string) => values.push(value) + 1;
  const plan = {
    n: 0,
    c: [] as [number, string][],
    h: [] as [string, string][],
    b: [] as [string, string][],
    s: [] as [number, number, string][],
    d: [] as number[],
    i: [] as [string, string][],
    a: [] as [number, number][],
    x: [] as number[],
  };
  for (const [entry, raw] of snapshot.raw) {
    const [kind, key] = entry.split("\u0000") as [EntryKind, string];
    plan.c.push([keyIndex(context.keys.entry(kind, key)), raw === null ? "" : await sha1(raw)]);
  }
  const deltas = new Map<string, number>();
  const add = (field: string, delta: number) => {
    if (delta !== 0) deltas.set(field, (deltas.get(field) ?? 0) + delta);
  };
  for (const kind of ENTRY_KINDS) {
    const after = next[kind] as Readonly<Record<string, unknown>>;
    const before = base[kind];
    for (const [key, value] of Object.entries(after)) {
      if (before.get(key) === value) continue;
      const raw = JSON.stringify(value);
      const redisKey = keyIndex(context.keys.entry(kind, key));
      plan.s.push([redisKey, valueIndex(raw), expiry(kind, value)]);
      if (kind === "threads") {
        const thread = value as LocalAgentThread;
        const previous = before.get(key) as LocalAgentThread | undefined;
        const old = threadCounts(previous, snapshot.raw.get(id({ kind, key })) ?? null);
        const now = threadCounts(thread, raw);
        add("active", now.active - old.active);
        add("pending", now.pending - old.pending);
        add("bytes", now.bytes - old.bytes);
        add(ownerActiveField(thread.scopeKey), now.active - old.active);
        if (previous === undefined) {
          add(ownerThreadsField(thread.scopeKey), 1);
          plan.a.push([keyIndex(context.keys.owner(thread.scopeKey)), valueIndex(key)]);
        }
        plan.x.push(keyIndex(context.keys.notify(key)));
      }
    }
    for (const key of before.keys())
      if (!(key in after)) {
        plan.d.push(keyIndex(context.keys.entry(kind, key)));
        if (kind === "threads") throw new Error("Redis agent state does not delete threads.");
      }
  }
  plan.i = [...deltas].map(([field, delta]) => [field, String(delta)]);
  for (const field of reads) {
    const delta = deltas.get(field) ?? 0;
    const limit = bounds.get(field);
    if (limit === undefined) plan.h.push([field, String(snapshot.counts.get(field) ?? 0)]);
    else if (delta > 0) plan.b.push([field, String(limit - delta)]);
  }
  plan.n = keyIndex(context.keys.counts);
  const client = await context.connect();
  const reply = await client.command("EVAL", [
    COMMIT_SCRIPT,
    String(keys.length),
    ...keys,
    JSON.stringify(plan),
    ...values,
  ]);
  return Number(reply) === 1;
}

/** When a stored entry expires, in milliseconds since the epoch, or "0" for never. */
function expiry(kind: EntryKind, value: unknown): string {
  if (kind === "threads" || kind === "createReceipts") return "0";
  const at = Date.parse((value as { expiresAt: string }).expiresAt);
  return Number.isFinite(at) ? String(Math.max(1, at)) : "0";
}
