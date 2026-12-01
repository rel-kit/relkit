/** The partial state an agent-state operation sees on layout version 2 (see `agent-state-store.ts`). */
import type { AgentStateUnloaded, LocalAgentState, LocalAgentThread } from "relkit/providers-local";
import { AGENT_STATE_UNLOADED, LOCAL_AGENT_STATE_VERSION } from "relkit/providers-local";
import {
  ownerActiveField,
  ownerThreadsField,
  threadCounts,
  type EntryKind,
} from "./agent-state-layout.js";
import {
  ENTRY_KINDS,
  MissingEntry,
  id,
  type AgentStateCall,
  type Base,
  type Snapshot,
} from "./agent-state-call.js";

/**
 * Builds the partial state an operation sees.
 * @param snapshot - Loaded values. @param call - The call, which records missed entries.
 * @param reads - Collects the counts an update reads; undefined for a read.
 * @returns The state and the parsed entries it started from.
 */
export function partialState(
  snapshot: Snapshot,
  call: AgentStateCall,
  reads: Set<string> | undefined,
): { readonly state: LocalAgentState; readonly base: Base } {
  const base = Object.fromEntries(
    ENTRY_KINDS.map((kind) => [kind, new Map()]),
  ) as unknown as Record<EntryKind, Map<string, unknown>>;
  const absent = new Set<string>();
  for (const ref of call.entries.values()) {
    const value = snapshot.raw.get(id(ref));
    if (value === null || value === undefined) absent.add(id(ref));
    else base[ref.kind as EntryKind].set(ref.key, JSON.parse(value) as unknown);
  }
  const indexes = Object.fromEntries(
    ENTRY_KINDS.map((kind) => [kind, entryIndex(kind, base[kind], absent, call, reads)]),
  );
  const state = {
    version: LOCAL_AGENT_STATE_VERSION,
    providerEpoch: snapshot.epoch,
    revision: 0,
    ...indexes,
    [AGENT_STATE_UNLOADED]: unloaded(
      snapshot,
      base.threads as Map<string, LocalAgentThread>,
      call,
      reads,
    ),
  } as unknown as LocalAgentState;
  return { state, base };
}

/**
 * One index of the state: its loaded entries, read-only, and a known absence for an entry that
 * was loaded and not found. Reading any other entry raises `MissingEntry`.
 */
function entryIndex(
  kind: EntryKind,
  loaded: Map<string, unknown>,
  absent: ReadonlySet<string>,
  call: AgentStateCall,
  reads: Set<string> | undefined,
): Record<string, unknown> {
  const target = Object.fromEntries(loaded);
  const known = (key: string) => key in target || absent.has(id({ kind, key }));
  const miss = (key: string): never => {
    const entry = { kind, key };
    if (reads === undefined) call.missed.push(entry);
    throw new MissingEntry(entry);
  };
  return new Proxy(target, {
    get: (object, key, receiver) => {
      if (typeof key !== "string") return Reflect.get(object, key, receiver);
      return known(key) ? Reflect.get(object, key, receiver) : miss(key);
    },
    has: (object, key) => {
      if (typeof key !== "string") return Reflect.has(object, key);
      return known(key) ? Reflect.has(object, key) : miss(key);
    },
    set: () => false,
    deleteProperty: () => false,
    defineProperty: () => false,
  });
}

/**
 * The counts of the threads a partial state did not load: the stored totals less what the loaded
 * threads add. Reading a count, except bytes, makes the update depend on it; reading a field the
 * call did not load raises `MissingEntry`, as an entry does.
 */
function unloaded(
  snapshot: Snapshot,
  threads: ReadonlyMap<string, LocalAgentThread>,
  call: AgentStateCall,
  reads: Set<string> | undefined,
): AgentStateUnloaded {
  const total = (field: string) => {
    const value = snapshot.counts.get(field);
    if (value === undefined) {
      const entry = { kind: "counts", key: field } as const;
      if (reads === undefined) call.missed.push(entry);
      throw new MissingEntry(entry);
    }
    reads?.add(field);
    return value;
  };
  const loaded = [...threads].map(([key, thread]) => ({
    thread,
    counts: threadCounts(thread, snapshot.raw.get(id({ kind: "threads", key })) ?? null),
  }));
  const owned = (scopeKey: string) => loaded.filter((item) => item.thread.scopeKey === scopeKey);
  return {
    get activeRuns() {
      return total("active") - loaded.reduce((sum, item) => sum + item.counts.active, 0);
    },
    get pendingControls() {
      return total("pending") - loaded.reduce((sum, item) => sum + item.counts.pending, 0);
    },
    // A soft limit: every append changes the stored bytes, so depending on them would make every
    // admission retry against every running agent.
    get encodedBytes() {
      return (
        (snapshot.counts.get("bytes") ?? 0) -
        loaded.reduce((sum, item) => sum + item.counts.bytes, 0)
      );
    },
    ownerActiveRuns: (scopeKey) =>
      total(ownerActiveField(scopeKey)) -
      owned(scopeKey).reduce((sum, item) => sum + item.counts.active, 0),
    ownerThreads: (scopeKey) => total(ownerThreadsField(scopeKey)) - owned(scopeKey).length,
  };
}
