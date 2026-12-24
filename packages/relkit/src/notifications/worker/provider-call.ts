/**
 * One call of a push adapter (Labs, design D8 and D11): a time limit that aborts its signal, and a
 * client span with the kind of call, the notification, the connection and the outcome. No text,
 * address, group, user or reason of the provider goes into the span.
 */
import { Context, Data, Effect } from "effect";
import { completeSpanEffect, startRootSpanEffect } from "../../invocation/root-span.js";
import type { SpanRuntime } from "../../invocation/span-runtime.js";
import type { PushResult } from "../provider.types.js";
import type { ClaimedDelivery, ProviderCall, PushConnection } from "./delivery.types.js";
import { CALL_TIMEOUT_MS } from "./limits.js";
import { pushAnswerOf, threwAnswer } from "./push-answer.js";

/** Records the spans of the calls; undefined records none. */
export const DeliverySpans = Context.Reference<SpanRuntime | undefined>(
  "relkit/notifications/DeliverySpans",
  { defaultValue: () => undefined },
);

/** The adapter threw. What it threw may hold the request, so nothing of it is carried. */
class AdapterThrew extends Data.TaggedError("AdapterThrew") {}

/**
 * Calls the adapter once.
 * @param connection - The entry.
 * @param delivery - The claimed delivery, whose ID is the idempotency key.
 * @param call - The call.
 * @returns What the provider made of it; a throw, a timeout and an unknown answer are `retry`.
 */
export const callProvider = Effect.fn("NotificationsWorker.call")(function* (
  connection: PushConnection,
  delivery: ClaimedDelivery,
  { make, privateValues, notification }: ProviderCall,
) {
  const call = Effect.tryPromise({
    try: async (signal) => make({ signal, entry: connection.key, idempotencyKey: delivery.id }),
    catch: () => new AdapterThrew(),
  }).pipe(
    Effect.map((answer) => pushAnswerOf(answer, privateValues)),
    Effect.catchTag("AdapterThrew", () => Effect.succeed(threwAnswer())),
    Effect.timeoutOrElse({
      duration: CALL_TIMEOUT_MS,
      orElse: () => Effect.succeed(TIMED_OUT),
    }),
  );
  const attributes = {
    "relkit.notification.call": delivery.kind,
    "relkit.notification.connection": connection.key,
    ...(notification === undefined ? {} : { "relkit.notification.id": notification }),
  };
  return yield* inClientSpan(attributes, call);
});

const TIMED_OUT: PushResult = {
  status: "retry",
  reason: `The provider gave no answer within ${CALL_TIMEOUT_MS / 1_000} seconds.`,
};

/** Runs the call in a span of its own: no invocation is running when a delivery leaves. */
function inClientSpan(
  attributes: Readonly<Record<string, string>>,
  call: Effect.Effect<PushResult>,
): Effect.Effect<PushResult> {
  return Effect.gen(function* () {
    const spans = yield* DeliverySpans;
    if (spans === undefined || spans.closed) return yield* call;

    return yield* Effect.acquireUseRelease(
      startRootSpanEffect(spans, "relkit.notification.deliver", "client"),
      (span) =>
        Effect.gen(function* () {
          Object.entries(attributes).forEach(([name, value]) => span.attribute(name, value));
          const result = yield* call;
          span.attribute("relkit.notification.outcome", result.status);
          if (result.status === "retry" || result.status === "refused")
            span.attribute("relkit.outcome", "provider-failure");
          return result;
        }),
      (span) => completeSpanEffect(span),
    );
  });
}
