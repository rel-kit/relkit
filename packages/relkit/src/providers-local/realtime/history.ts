/** What stays of a realtime partition's history once its events are removed or it is dropped. */
import type { AppendChannelEvent, RealtimeScope } from "../../realtime/internal.js";
import type { LocalRealtimeState, StoredRealtimeEvent, StoredRealtimePartition } from "./state.js";

/**
 * Finds where a partition's history starts after a removal. The sequence is shared by every channel
 * of the profile, so only an event this partition removed moves the start: the numbers between two
 * of its events belong to other channels and are not lost history.
 * @param before - Partition before the removal.
 * @param retained - Events that stay, oldest first.
 * @returns The position after the last removed event, or the start it already had.
 */
export function historyStartOf(
  before: StoredRealtimePartition,
  retained: readonly StoredRealtimeEvent[],
): number {
  const first = retained[0]?.sequence ?? Number.POSITIVE_INFINITY;
  const removed = before.events.filter((event) => event.sequence < first).at(-1);
  return removed === undefined ? before.historyStart : removed.sequence + 1;
}

/**
 * Drops the partitions that take no capacity, and keeps the last sequence of them all, which tells a
 * later reader that events are gone. Every change reads and writes the whole snapshot, so looking at
 * each partition adds no other order of work.
 * @param state - Persisted domain snapshot.
 * @param key - The partition being written, which stays with its own history.
 * @param now - Clock time in milliseconds.
 * @returns The snapshot without the dropped partitions and their bytes.
 */
export function dropExpiredPartitions(
  state: LocalRealtimeState,
  key: string,
  now: number,
): LocalRealtimeState {
  const entries = Object.entries(state.partitions);
  const kept = entries.filter(
    ([name, partition]) => name === key || isLivePartition(partition, now),
  );
  if (kept.length === entries.length) return state;

  const names = new Set(kept.map(([name]) => name));
  let { retainedBytes, removed = 0 } = state;
  for (const [name, { events, historyStart }] of entries) {
    if (names.has(name)) continue;
    removed = Math.max(removed, historyStart - 1, events.at(-1)?.sequence ?? 0);
    for (const { encodedBytes } of events) retainedBytes -= encodedBytes;
  }
  return { ...state, partitions: Object.fromEntries(kept), retainedBytes, removed };
}

/**
 * Tells whether an append would give its profile more live partitions than it may have.
 * @param state - A snapshot without the expired partitions but the one being written.
 * @param key - The partition being written.
 * @param request - Its profile, which a directory may hold several of, and the limit.
 * @param now - Clock time in milliseconds.
 * @returns True when the partition is not live and as many others are as the limit allows.
 */
export function isProfileFull(
  state: LocalRealtimeState,
  key: string,
  { profile, limits }: Pick<AppendChannelEvent, "profile" | "limits">,
  now: number,
): boolean {
  const own = state.partitions[key];
  if (own !== undefined && isLivePartition(own, now)) return false;
  const others = Object.keys(state.partitions).filter(
    (name) => name !== key && (JSON.parse(name) as RealtimeScope).profile === profile,
  );
  return others.length >= limits.maxPartitions;
}

/** A partition takes capacity while it has an unexpired event or lease. */
function isLivePartition({ presence, events }: StoredRealtimePartition, now: number): boolean {
  return [...presence, ...events].some(({ expiresAt }) => Date.parse(expiresAt) > now);
}
