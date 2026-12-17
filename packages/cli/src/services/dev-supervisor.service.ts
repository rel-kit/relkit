/** Adapts candidate ownership and resolves fresh per-generation development environment values. */
import { Context, Effect, Layer, Semaphore } from "effect";
import { startCandidate, verifyCandidate, type CandidateOptions } from "../supervisor/index.js";
import { cliPromise } from "../cli-errors.js";
import { observeCli } from "../cli-runtime.js";
import { recordSequenceEndingNow, recordSpanAt } from "../timings/timings.service.js";
import { takePrewarmWait } from "../supervisor/candidate-prewarm.js";
import { ownedNativePromise } from "./owned-promise.js";
import { CliDevEnvironment, devEnvironmentLayer } from "./dev-environment.service.js";
import type { DevSupervisorOperations } from "./dev-supervisor.types.js";

/** Variable that protects a server's internal endpoints with a bearer token. */
const INTERNAL_TOKEN = "RELKIT_INTERNAL_ENDPOINT_TOKEN";

/** Explicit SDK authority for development generations and their stable proxy. */
export class CliDevSupervisor extends Context.Service<CliDevSupervisor, DevSupervisorOperations>()(
  "relkit/cli/DevSupervisor",
) {}

/**
 * Adapts individual public supervisor SDK calls without wrapping CLI orchestration.
 * @returns A lazy, replaceable native SDK Layer.
 * @example
 * ```ts
 * import { Effect } from "effect";
 * import { createSupervisorProxy } from "@relkit/cli/supervisor";
 * const proxy = createSupervisorProxy({ port: 0 });
 * await Effect.runPromise(CliDevSupervisor.use((sdk) => sdk.stopProxy(proxy)).pipe(Effect.provide(devSupervisorLayer)));
 * ```
 */
export const devSupervisorLayer = Layer.effect(
  CliDevSupervisor,
  Effect.gen(function* () {
    const environment = yield* CliDevEnvironment;
    const probeTokens = new WeakMap<object, string>();
    return CliDevSupervisor.of({
      ...supervisorMutations(),
      start: (options) =>
        observeCli(
          "dev.candidate.start",
          environment.resolve(options.projectRoot).pipe(
            Effect.flatMap((values) =>
              ownedNativePromise("dev.candidate.start", (signal) =>
                startWithProbeToken(
                  { ...options, environment: { ...values, ...options.environment } },
                  signal,
                  probeTokens,
                ),
              ),
            ),
            Effect.tap(() => {
              const wait = takePrewarmWait();
              return wait === undefined
                ? Effect.void
                : recordSpanAt("dev.candidate.prewarm", wait.start, wait.duration);
            }),
          ),
        ),
      verify: (options) =>
        observeCli(
          "dev.candidate.verify",
          Effect.gen(function* () {
            const verified = yield* ownedNativePromise("dev.candidate.verify", (signal) =>
              verifyCandidate({
                ...options,
                ...probeFetch(options.fetch, probeTokens.get(options.candidate)),
                signal: options.signal ? AbortSignal.any([signal, options.signal]) : signal,
              }),
            );
            // `--timings`: one line per provider entry, as the server measured it.
            yield* recordSequenceEndingNow(
              (verified.providerReadiness ?? []).map((provider) => ({
                name: "provider.ready",
                duration: provider.durationMs,
                detail: provider.entry,
              })),
            );
          }),
        ),
    } satisfies DevSupervisorOperations);
  }),
).pipe(Layer.provide(devEnvironmentLayer));

/**
 * Starts a candidate and keeps the token its internal endpoints require.
 * @param options - Candidate options with the resolved environment.
 * @param signal - Cancellation of the start.
 * @param tokens - Token of each started candidate.
 * @returns The started candidate.
 */
async function startWithProbeToken(
  options: CandidateOptions,
  signal: AbortSignal,
  tokens: WeakMap<object, string>,
) {
  const candidate = await startAcquiredCandidate(options, signal);
  const token = options.environment?.[INTERNAL_TOKEN];
  if (token !== undefined) tokens.set(candidate, token);
  return candidate;
}

/**
 * Sends a candidate's own token with its verification probes, which go only to that candidate.
 * @param base - Session transport, when it has one. @param token - Token the candidate requires.
 * @returns The probe transport, or nothing without a token.
 */
function probeFetch(base: typeof fetch = fetch, token?: string): { fetch?: typeof fetch } {
  if (token === undefined) return base === fetch ? {} : { fetch: base };
  const authorized = (input: Parameters<typeof fetch>[0], init?: RequestInit) =>
    base(input, { ...init, headers: { ...init?.headers, authorization: `Bearer ${token}` } });
  return { fetch: authorized as typeof fetch };
}

/** Keeps listener admission and physical cleanup owned by this supervisor instance. */
function supervisorMutations(): Pick<
  DevSupervisorOperations,
  "dispose" | "drain" | "listen" | "stopProxy"
> {
  const proxies = new WeakMap<
    Parameters<DevSupervisorOperations["listen"]>[0],
    Semaphore.Semaphore
  >();
  /**
   * Serializes a native listener mutation through its physical SDK receipt.
   * @param proxy - Session-owned stable listener.
   * @param operation - Single native SDK mutation.
   * @returns Lazy joined mutation; stop cannot finish before an admitted listen opens.
   */
  const listenerMutation = (
    proxy: Parameters<DevSupervisorOperations["listen"]>[0],
    operation: Effect.Effect<void, import("../cli-errors.js").CliAdapterError>,
  ) =>
    Effect.suspend(() => {
      const gate = proxies.get(proxy) ?? Semaphore.makeUnsafe(1);
      proxies.set(proxy, gate);
      return gate.withPermits(1)(operation).pipe(Effect.uninterruptible);
    });
  return {
    dispose: (candidate) =>
      observeCli(
        "dev.candidate.dispose",
        cliPromise("dev.candidate.dispose", () => candidate.dispose()).pipe(Effect.uninterruptible),
      ),
    drain: (drain) =>
      observeCli(
        "dev.generation.drain",
        cliPromise("dev.generation.drain", () => drain.drain()).pipe(Effect.uninterruptible),
      ),
    listen: (proxy) =>
      observeCli(
        "dev.proxy.listen",
        listenerMutation(
          proxy,
          cliPromise("dev.proxy.listen", () => proxy.listen()).pipe(Effect.asVoid),
        ),
      ),
    stopProxy: (proxy) =>
      observeCli(
        "dev.proxy.stop",
        listenerMutation(
          proxy,
          cliPromise("dev.proxy.stop", () => proxy.stop()),
        ),
      ),
  };
}

/**
 * Forwards cancellation only until the SDK transfers an acquired candidate to its stop owner.
 * @param options - Unpublished generation and the session's admission signal.
 * @param owned - Foreign acquisition cancellation, joined by the surrounding scope.
 * @returns Physical acquisition settlement after all temporary signal links are removed.
 * @remarks An acquired child receives termination through stop/dispose, avoiding a second SIGTERM.
 */
function startAcquiredCandidate(options: CandidateOptions, owned: AbortSignal) {
  const acquisition = new AbortController();
  const sources = options.signal === undefined ? [owned] : [owned, options.signal];
  const detach = sources.map((source) => {
    const forward = () => acquisition.abort(source.reason);
    if (source.aborted) forward();
    else source.addEventListener("abort", forward, { once: true });
    return () => source.removeEventListener("abort", forward);
  });
  return startCandidate({ ...options, signal: acquisition.signal }).finally(() => {
    for (const remove of detach) remove();
  });
}
