/**
 * Installs native executable cancellation without importing command dispatch.
 * This compatibility edge retains established product codes; the invocation's
 * finally block removes exactly the listeners it acquired.
 */

/** The signals that stop a command, with the status each one ends it with. */
export const SIGNAL_EXIT_CODES = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 } as const;

const EXIT_CODES: Readonly<Record<string, number>> = SIGNAL_EXIT_CODES;

/**
 * Cancels an invocation with the established reason of a stop signal.
 * @param controller - Executable-owned cancellation authority.
 * @param signal - `SIGINT`, `SIGTERM` or `SIGHUP`.
 */
export function abortInvocation(controller: AbortController, signal: string): void {
  controller.abort(
    Object.assign(new Error(`Received ${signal}.`), {
      code: "RELKIT_INTERRUPTED",
      exitCode: EXIT_CODES[signal] ?? 1,
      signal,
    }),
  );
}

/**
 * Owns INT/TERM/HUP listeners for one invocation controller.
 * @param controller - Executable-owned cancellation authority.
 * @returns Exact release callback; native listeners never execute an Effect.
 */
export function installInvocationSignals(controller: AbortController): () => void {
  const handlers = Object.keys(EXIT_CODES).map(
    (signal) => [signal, () => abortInvocation(controller, signal)] as const,
  );
  for (const [signal, handler] of handlers) process.on(signal, handler);
  return () => {
    for (const [signal, handler] of handlers) process.removeListener(signal, handler);
  };
}

/** An error nothing caught, which stops the invocation like a signal does. */
export class UncaughtError extends Error {
  override readonly name = "UncaughtError";
  readonly code = "RELKIT_INTERNAL_ERROR";
  readonly exitCode = 1;

  /** @param cause - What was thrown or rejected. */
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
  }
}

/**
 * Tells whether an invocation was stopped by an error nothing caught.
 * @param value - The reason of the invocation's cancellation.
 * @returns Whether its `cause` is that error.
 */
export function isUncaught(value: unknown): value is UncaughtError {
  // The built executable is a bundle with a class of its own, so the name decides.
  return value instanceof Error && value.name === "UncaughtError";
}

/** How long the cleanup after an uncaught error may take before the process ends anyway. */
const CLEANUP_LIMIT_MS = 10_000;

/**
 * Stops the invocation on an exception or a rejection nothing caught, so its cleanup runs and the
 * error prints like any other.
 * @param controller - Executable-owned cancellation authority.
 * @param overdue - Prints the error and ends the process when the cleanup does not finish.
 * @returns Exact release callback.
 */
export function installUncaughtHandlers(
  controller: AbortController,
  overdue: (error: unknown) => void,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const handler = (error: unknown) => {
    // A second error while the cleanup runs is its consequence.
    if (timer !== undefined) return;
    controller.abort(new UncaughtError(error));
    timer = setTimeout(() => overdue(error), CLEANUP_LIMIT_MS);
  };
  process.on("uncaughtException", handler);
  process.on("unhandledRejection", handler);
  return () => {
    clearTimeout(timer);
    process.removeListener("uncaughtException", handler);
    process.removeListener("unhandledRejection", handler);
  };
}
