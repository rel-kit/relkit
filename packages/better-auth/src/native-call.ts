/** Bridges Better Auth's Promise calls into observed, redacted Effects and back. */
import { observeExecution } from "relkit/contracts/operation";
import { frameworkTrace } from "relkit/invocation";
import { Cause, Effect } from "effect";
import { AuthFailure } from "./auth.errors.js";
import { redactSpecializedTrace } from "./trace-redaction.js";

const operations = new Set([
  "auth.acquire",
  "auth.handler",
  "auth.session",
  "auth.api",
  "auth.factory",
]);

/**
 * Suspends an uncancellable SDK call until it settles.
 * @typeParam A - Native success value.
 * @param operation - Bounded diagnostic label.
 * @param run - Native call, invoked only during execution.
 * @returns A lazy effect failing with AuthFailure; interruption waits for settlement.
 */
export function nativeCall<A>(operation: string, run: () => A | PromiseLike<A>) {
  return Effect.uninterruptible(
    Effect.tryPromise({
      try: () => Promise.resolve().then(run),
      catch: (cause) => new AuthFailure({ operation, cause }),
    }),
  );
}

/**
 * Translates one failure without erasing mixed cleanup or interruption causes.
 * @typeParam E - Internal typed failure.
 * @param cause - Authoritative Effect cause.
 * @returns The original lone rejection, or an AggregateError retaining all reasons.
 */
export function squashAuthCause<E>(cause: Cause.Cause<E>): unknown {
  const translated = Cause.map(cause, (error) =>
    error instanceof AuthFailure ? error.cause : error,
  );
  if (translated.reasons.length <= 1) return Cause.squash(translated);
  const errors = translated.reasons.map((reason) =>
    reason._tag === "Fail"
      ? reason.error
      : reason._tag === "Die"
        ? // Effect elects a typed failure to a defect once a cleanup defect joins it.
          reason.defect instanceof AuthFailure
          ? reason.defect.cause
          : reason.defect
        : new Error("Authentication work interrupted"),
  );
  return new AggregateError(errors, "Authentication work and cleanup failed", {
    cause: translated,
  });
}

/**
 * Observes authentication work once through the configured caller sinks.
 * @param operation - Bounded label; other auth method names become `auth.api`.
 * @param effect - Lazy work; payloads are never recorded.
 * @returns The observed Effect retaining values, causes and requirements.
 */
export function observeSpecializedOperation<A, E, R>(
  operation: `auth.${string}`,
  effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> {
  const label = operations.has(operation) ? operation : "auth.api";
  return redactSpecializedTrace(
    observeExecution("runtime", label, effect, () => ({ operations: 1 })).pipe(
      Effect.withSpan(`relkit.${label}`),
    ),
  );
}

/**
 * Bridges invocation parenting without capturing auth sessions or SDK results.
 * @typeParam A - Private operation result.
 * @param operation - Bounded operation label.
 * @param run - Existing runtime boundary.
 * @returns The original result; the invocation span sees only void.
 */
export async function runSpecializedTrace<A>(operation: string, run: () => Promise<A>): Promise<A> {
  let result: { readonly value: A } | undefined;
  let failure: { readonly cause: unknown } | undefined;
  try {
    await frameworkTrace.span(`relkit.${operation}`, {}, async () => {
      try {
        result = { value: await run() };
      } catch (cause) {
        failure = { cause };
        // SDK messages may include tokens or row values: trace only bounded failure text.
        throw new Error("Authentication operation failed");
      }
    });
  } catch (cause) {
    throw failure === undefined ? cause : failure.cause;
  }
  if (result === undefined) throw new TypeError("Authentication operation did not complete");
  return result.value;
}
