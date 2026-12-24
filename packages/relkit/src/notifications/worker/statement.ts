/**
 * One statement of the worker (Labs, design D8). One that has started is finished before the worker
 * stops, since the database closes after it.
 */
import { Data, Effect } from "effect";
import { withNativeEffectContext } from "../../runtime-effect/index.js";

/**
 * A statement the database did not run. A driver's message quotes the statement with its values, so
 * it is left out.
 */
export class DeliveryStoreError extends Data.TaggedError("DeliveryStoreError")<{
  /** What the worker was doing. */
  readonly operation: string;
  /** The `RELKIT_DB_*` code, when the failure has one. */
  readonly code: string;
}> {}

/**
 * Runs one statement.
 * @typeParam Value - Its result.
 * @param operation - What the worker is doing, for the log.
 * @param run - The call of a repository.
 * @returns The result; an interruption waits for it.
 */
export function statement<Value>(
  operation: string,
  run: () => Promise<Value>,
): Effect.Effect<Value, DeliveryStoreError> {
  return Effect.withFiber((fiber) =>
    Effect.tryPromise({
      try: () => withNativeEffectContext(fiber.context, run),
      catch: (cause) => new DeliveryStoreError({ operation, code: codeOf(cause) }),
    }),
  ).pipe(Effect.uninterruptible);
}

function codeOf(cause: unknown): string {
  const code: unknown = cause instanceof Error ? Reflect.get(cause, "code") : undefined;
  return typeof code === "string" && /^RELKIT_DB_[A-Z_]{1,60}$/u.test(code) ? code : "unknown";
}
