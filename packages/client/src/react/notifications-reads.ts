/** Reads one user's inbox again, one read after another, so that none is lost to another. */
import { hashKey, type QueryClient, type QueryKey } from "@tanstack/react-query";

/** The reads of one inbox, shared by every component that shows it. */
export interface InboxReads {
  /** Reads what is on screen again. Calls made before the read starts share it. */
  readonly refresh: () => Promise<void>;
  /** Runs another read of the inbox after those that wait. */
  readonly run: (read: () => Promise<unknown>) => Promise<void>;
}

const inboxes = new WeakMap<QueryClient, Map<string, InboxReads>>();

/**
 * Finds the reads of one inbox, or starts them.
 * @param queryClient - Holds the cached rows.
 * @param keys - Key prefixes of the inbox's queries, which name the user and the service.
 * @returns The shared reads.
 */
export function inboxReads(queryClient: QueryClient, keys: readonly QueryKey[]): InboxReads {
  const known = inboxes.get(queryClient) ?? new Map<string, InboxReads>();
  inboxes.set(queryClient, known);
  const id = hashKey(keys);
  const reads = known.get(id) ?? createReads(queryClient, keys);
  known.set(id, reads);
  return reads;
}

function createReads(queryClient: QueryClient, keys: readonly QueryKey[]): InboxReads {
  let last = Promise.resolve();
  let waiting: Promise<void> | undefined;

  const run: InboxReads["run"] = (read) => {
    last = last.then(read).then(
      () => undefined,
      () => undefined,
    );
    return last;
  };
  const readAgain = async (): Promise<void> => {
    waiting = undefined;
    // A first read still on its way may be older than the event that asked for this one, and
    // TanStack Query would join it instead of starting over.
    await Promise.all(keys.map((queryKey) => queryClient.cancelQueries({ queryKey })));
    await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };
  return { run, refresh: () => (waiting ??= run(readAgain)) };
}
