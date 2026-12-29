/**
 * Composes one scoped CLI runtime and preserves its cleanup evidence at the native edge.
 * Logger construction imports its narrow owner so prepared commands do not evaluate
 * unrelated runtime services merely to install invocation-level logging policy.
 */
import { Cause, Effect, Exit, Layer, ManagedRuntime, type Scope } from "effect";
import { observeExecution, runExecutionPromise } from "relkit/contracts/operation";
import { createLoggerLayer } from "relkit/runtime-effect/logger";
import { cliOriginalError } from "./cli-errors.js";
import { CliCleanup, cleanupLayer } from "./services/cleanup.service.js";
import {
  cliCleanupFailures,
  cliCleanupSnapshotUnsafe,
  retainCliCleanupFailures,
} from "./cli-cleanup-evidence.js";
import type { CleanupCapabilities } from "./services/cleanup.types.js";
import { thrownOf } from "./cli-cause-evidence.js";
import type { CliCleanupReport } from "./cli-runtime.types.js";
import { timedOperation } from "./timings/timings.service.js";

/**
 * Observes one named CLI operation without changing its typed requirements or cause.
 * @typeParam A - Successful operation value.
 * @typeParam E - Expected domain failures.
 * @typeParam R - Required services.
 * @param operation - Bounded declaration-owned operation label.
 * @param effect - Lazy domain work.
 * @param workload - Bounded work counts, evaluated at execution.
 * @returns The original effect with shared CLI observation, and a `--timings` span when the
 *   invocation asked for timings.
 */
export function observeCli<A, E, R>(
  operation: string,
  effect: Effect.Effect<A, E, R>,
  workload: () => Readonly<Record<string, number>> = () => ({}),
): Effect.Effect<A, E, R> {
  return timedOperation(operation, observeExecution("cli", operation, effect, workload), workload);
}

/**
 * Executes a public Promise edge with one acquired service graph and lifetime.
 * @typeParam A - Public success value.
 * @typeParam E - Domain failure preserving its object identity.
 * @typeParam R - Services supplied by this invocation's Layer.
 * @typeParam LE - Layer acquisition failure.
 * @param effect - Lazy domain operation; service methods never execute effects themselves.
 * @param layer - Invocation-owned live or test dependency graph.
 * @param signal - Optional caller cancellation.
 * @param report - Receives cleanup failures beside any outcome; without it they stay on the owner.
 * @returns The original public result after scoped cleanup completes.
 * @throws The original typed failure, defect, or interruption cause; `failuresBeside` reads the
 *   other failures of the same cause.
 */
export async function runCliEffect<A, E, R, LE>(
  effect: Effect.Effect<A, E, R | Scope.Scope>,
  layer: Layer.Layer<R, LE>,
  signal?: AbortSignal,
  report?: CliCleanupReport,
): Promise<A> {
  const logging = createLoggerLayer({
    component: "cli",
    human: false,
    json: false,
  });
  const runtime = ManagedRuntime.make(
    Layer.merge(cleanupLayer, layer).pipe(Layer.provideMerge(logging)),
  );
  let cleanup: CleanupCapabilities | undefined;
  let owner: unknown;
  let disposal: unknown;
  try {
    cleanup = await runExecutionPromise(runtime, CliCleanup);
    const exit = await runtime.runPromiseExit(
      Effect.scoped(effect).pipe(Effect.mapError(cliOriginalError)),
      signal === undefined ? undefined : { signal },
    );
    if (Exit.isFailure(exit)) throw thrownOf(exit.cause);
    owner = exit.value;
    return exit.value;
  } catch (error) {
    owner = signal?.aborted ? signal.reason : error;
    throw error;
  } finally {
    try {
      await runtime.dispose();
    } catch (error) {
      disposal = error;
    }
    const evidence = cleanup ? cliCleanupSnapshotUnsafe(cleanup) : [];
    const receipts =
      disposal === undefined
        ? evidence
        : [...evidence, { operation: "cli.runtime.release", cause: Cause.fail(disposal) }];
    retainCliCleanupFailures(owner, receipts);
    const retained = cliCleanupFailures(owner);
    const issues = retained.length > 0 ? retained : receipts;
    if (issues.length > 0) report?.(issues);
  }
}
