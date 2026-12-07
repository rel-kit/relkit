/**
 * The `replicas` option of the `postgres()` entry (Labs): each replica is checked like the entry's own
 * URL and kept as a URL or a binding reference, resolved when the application starts.
 * @experimental Labs: read replicas can change in any release.
 */
import type { PostgresUrlInput } from "./providers.types.js";

/**
 * Validates the replicas of the entry.
 * @param replicas - The authored replicas.
 * @param url - Checks one URL or binding and returns it normalized.
 * @param waitMs - How long a read waits for a replica to catch up: 0 to 5000 ms.
 * @returns The behavior fields, empty when there are none.
 * @throws TypeError for a value that is not a list, an invalid URL or an invalid wait.
 */
export function replicaOptions(
  replicas: readonly PostgresUrlInput[] | undefined,
  url: (input: PostgresUrlInput) => PostgresUrlInput,
  waitMs?: number,
): { readonly replicas?: readonly PostgresUrlInput[]; readonly replicaWaitMs?: number } {
  if (waitMs !== undefined && (!Number.isSafeInteger(waitMs) || waitMs < 0 || waitMs > 5_000))
    throw new TypeError("postgres replicaWaitMs must be an integer from 0 to 5000");
  if (replicas === undefined) {
    if (waitMs !== undefined) throw new TypeError("postgres replicaWaitMs needs replicas");
    return {};
  }
  if (!Array.isArray(replicas) || replicas.length === 0)
    throw new TypeError("postgres replicas must be a non-empty list of URLs or bindings");
  return {
    replicas: replicas.map((replica) => url(replica)),
    ...(waitMs === undefined ? {} : { replicaWaitMs: waitMs }),
  };
}
