/** What a provider call on layout version 2 shares with its store, and how entries are named. */
import type { RedisProtocolClient } from "./client.js";
import { RECEIPT_KINDS, type AgentStateKeys, type EntryKind } from "./agent-state-layout.js";

/** The indexes of the state that are stored as entries. */
export const ENTRY_KINDS: readonly EntryKind[] = ["threads", ...RECEIPT_KINDS];

/** An entry by its index in the state and its storage key there, or a field of `counts`. */
export interface EntryRef {
  readonly kind: EntryKind | "counts";
  readonly key: string;
}

/** Raised by a partial state when an operation reads an entry that was not loaded. */
export class MissingEntry extends Error {
  constructor(readonly entry: EntryRef) {
    super(`Redis agent state read ${entry.kind} entry it did not load.`);
  }
}

/** What a provider call shares with its store. */
export interface AgentStateCall {
  /** Entries to load: the call's thread and receipts, and any an earlier attempt missed. */
  readonly entries: Map<string, EntryRef>;
  /** Fields of `counts` to load: the application's and the request principal's. */
  readonly fields: Set<string>;
  /** Entries a read found missing. */
  readonly missed: EntryRef[];
  /** Whether an update of this call was committed. */
  committed: boolean;
  /** The limits of the request's counts, by field of `counts`. */
  readonly bounds: ReadonlyMap<string, number>;
}

/** What the store needs from its provider. */
export interface AgentStateStoreContext {
  readonly keys: AgentStateKeys;
  readonly connect: () => Promise<RedisProtocolClient>;
  /** Creates the epoch (moving layout version 1 first) when it is absent. */
  readonly ensureEpoch: () => Promise<string>;
}

/** What one load read: the epoch, the raw entries by `id`, and the loaded fields of `counts`. */
export interface Snapshot {
  readonly epoch: string;
  readonly raw: Map<string, string | null>;
  readonly counts: ReadonlyMap<string, number>;
}

/** The loaded entries of each index, parsed. */
export type Base = Readonly<Record<EntryKind, ReadonlyMap<string, unknown>>>;

/** Adds an entry an attempt found missing to what the call loads. */
export function include(call: AgentStateCall, entry: EntryRef): void {
  if (entry.kind === "counts") call.fields.add(entry.key);
  else call.entries.set(id(entry), entry);
}

/** The identity of an entry in `AgentStateCall.entries`. */
export function id(entry: EntryRef): string {
  return `${entry.kind}\u0000${entry.key}`;
}
