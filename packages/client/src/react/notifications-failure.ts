"use client";

import { useCallback, useState } from "react";

/** Runs a user's changes and keeps why the last one failed. */
export interface OwnFailure {
  /** The last change's failure, or null after a success and for another user. */
  readonly error: unknown;
  /** Runs one change. It never rejects. */
  readonly attempt: (change: () => Promise<unknown>) => Promise<void>;
}

/**
 * Keeps the last failure of one user's changes, out of sight of the next user.
 * @param owner - Names the user and the service, or undefined before the client is ready.
 * @returns The failure and the runner that sets it.
 */
export function useOwnFailure(owner: string | undefined): OwnFailure {
  const [failure, setFailure] = useState<{
    readonly owner: typeof owner;
    readonly error: unknown;
  }>();
  const attempt = useCallback(
    async (change: () => Promise<unknown>): Promise<void> => {
      setFailure(undefined);
      try {
        await change();
      } catch (error) {
        setFailure({ owner, error });
      }
    },
    [owner],
  );
  return { attempt, error: failure?.owner === owner ? (failure?.error ?? null) : null };
}
