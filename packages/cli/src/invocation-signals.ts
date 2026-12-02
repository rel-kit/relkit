/**
 * Installs native executable cancellation without importing command dispatch.
 * This compatibility edge retains established product codes; the invocation's
 * finally block removes exactly the listeners it acquired.
 */

const EXIT_CODES: Readonly<Record<string, number>> = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 };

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

/**
 * Projects the established last-setting-wins JSON flag without loading a parser.
 * @param argv - Literal invocation arguments.
 * @returns Selected JSON mode, including explicit false overrides.
 */
export function invocationJsonMode(argv: readonly string[]): boolean {
  let enabled = false;
  for (const argument of argv) {
    if (argument === "--json" || argument === "--json=true") enabled = true;
    else if (argument === "--json=false") enabled = false;
  }
  return enabled;
}
