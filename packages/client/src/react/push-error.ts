/**
 * The push provider's script failed in this browser. `cause` holds its own error.
 * @example if (push.error?.code === "PUSH_PROVIDER_FAILED") console.warn(push.error.cause);
 * @experimental Notifications are Labs and can change in any release.
 */
export class RelkitPushError extends Error {
  readonly code = "PUSH_PROVIDER_FAILED";
  readonly status = 0;
  readonly data = undefined;
  readonly defined = false as const;

  /**
   * Wraps the provider's failure.
   * @param cause - What the script failed with.
   */
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : "The push provider's script failed.", { cause });
    this.name = "RelkitPushError";
  }
}

/**
 * Runs one step of the provider's script and tells its failure from one of the service's routes.
 * @param step - The step, which may call the service through `ask`.
 * @returns The step's result.
 * @throws RelkitPushError when the script fails, or the route's own error when that failed.
 */
export async function providerStep<Result>(
  step: (ask: <Answer>(call: () => Promise<Answer>) => Promise<Answer>) => Promise<Result>,
): Promise<Result> {
  const refusals = new Set<unknown>();
  try {
    return await step(async (call) => {
      try {
        return await call();
      } catch (error) {
        refusals.add(error);
        throw error;
      }
    });
  } catch (error) {
    throw refusals.has(error) ? error : new RelkitPushError(error);
  }
}
