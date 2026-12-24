/** What a write fails with when another request changes the same rows at the same time. */
const CONFLICTS: ReadonlySet<unknown> = new Set([
  "RELKIT_DB_UNIQUE_VIOLATION",
  "RELKIT_DB_LOCK_CONFLICT",
]);

/**
 * Whether a write lost against another request, so that it can be tried again.
 * @param cause - What the database rejected with.
 * @returns True for a taken unique key and a lock another request holds.
 */
export function isWriteConflict(cause: unknown): boolean {
  return CONFLICTS.has(databaseCodeOf(cause));
}

/**
 * The code of a failure of the database.
 * @param cause - What it rejected with.
 * @returns The code; undefined for a failure without one.
 */
export function databaseCodeOf(cause: unknown): unknown {
  return cause instanceof Error ? Reflect.get(cause, "code") : undefined;
}
