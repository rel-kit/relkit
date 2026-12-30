/** Reports of work that is tried again and again, such as a loop that waits for its database. */
import { Effect, Ref } from "effect";
import { errorSummary } from "./coded-log.js";

/**
 * Makes a reporter for work that repeats: a reason is reported when it first appears, and again
 * once the work succeeded in between, so an outage is one line and not one line a second.
 * @typeParam E - The failure of the work.
 * @param reasonOf - Says why it failed, in words that stay the same for the same reason.
 * @param report - Reports the failure.
 * @returns A function that adds the report to one try and leaves its result as it is.
 * @example const reported = yield* reportingNewReasons(repeatedReason, (error) => Effect.logError(error));
 */
export const reportingNewReasons = Effect.fnUntraced(function* <E>(
  reasonOf: (failure: E) => string,
  report: (failure: E) => Effect.Effect<void>,
) {
  const reasons = yield* Ref.make<ReadonlySet<string>>(new Set());

  return <A, R>(attempt: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    attempt.pipe(
      Effect.tap(() => Ref.set(reasons, new Set())),
      Effect.tapError((failure) =>
        Effect.gen(function* () {
          const reason = reasonOf(failure);
          const reported = yield* Ref.getAndUpdate(reasons, (known) => new Set([...known, reason]));
          if (!reported.has(reason)) {
            yield* report(failure);
          }
        }),
      ),
    );
});

/**
 * Says why repeated work failed. The words alone are not enough: a database client gives every
 * refused statement the same ones, and only the code tells them apart.
 * @typeParam E - The failure of the work.
 * @param failure - What it failed with.
 * @returns Its words, kind and code.
 */
export function repeatedReason<E>(failure: E): string {
  return `${String(failure)} ${JSON.stringify(errorSummary(failure))}`;
}
