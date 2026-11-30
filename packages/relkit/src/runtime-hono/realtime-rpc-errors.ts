import { ORPCError } from "@orpc/server";

/** Public statuses of realtime limits: a principal's limit, then the capacity of the provider. */
export const realtimeErrorStatuses = {
  REALTIME_PRINCIPAL_OVERLOADED: 429,
  REALTIME_PROVIDER_OVERLOADED: 503,
} as const;

const messages: Readonly<Record<keyof typeof realtimeErrorStatuses, string>> = {
  REALTIME_PRINCIPAL_OVERLOADED: "Realtime limit reached for this principal.",
  REALTIME_PROVIDER_OVERLOADED: "Realtime capacity is full.",
};

/**
 * Names the realtime limit a provider rejected with, if it is one.
 * @param error - A provider rejection, as the local and Redis providers raise it.
 * @returns The public code of the limit, or undefined for any other failure.
 */
function limitCode(error: unknown): keyof typeof realtimeErrorStatuses | undefined {
  if (!(error instanceof Error)) return undefined;
  const code = (error as { readonly code?: unknown }).code;
  if (code === "REALTIME_PRINCIPAL_OVERLOADED" || code === "REALTIME_PROVIDER_OVERLOADED")
    return code;
  // The local provider's presence admission reports its capacity as the message.
  return error.message === "PRESENCE_CAPACITY_EXCEEDED"
    ? "REALTIME_PROVIDER_OVERLOADED"
    : undefined;
}

/**
 * Answers a realtime limit with its typed status, 429 or 503, and leaves every other failure as
 * it was. The status is set on the error itself, because a failure while a stream is read does
 * not pass the handler's status interceptor.
 * @param error - The rejection of a realtime RPC.
 * @returns A typed ORPCError for a limit, otherwise the original value.
 */
export function realtimeRpcError(error: unknown): unknown {
  const code = limitCode(error);
  if (code === undefined) return error;
  return new ORPCError(code, { status: realtimeErrorStatuses[code], message: messages[code] });
}

/**
 * Maps the failures of a realtime stream without wrapping it in a generator, so `return` reaches
 * the source at once even while a read is pending.
 * @param iterable - The realtime frames.
 * @returns The same frames; a limit rejects with its typed status.
 */
export function withRealtimeErrors<A>(iterable: AsyncIterable<A>): AsyncIterableIterator<A> {
  const iterator = iterable[Symbol.asyncIterator]();
  const mapped = <R>(promise: Promise<R>) =>
    promise.catch((error: unknown) => {
      throw realtimeRpcError(error);
    });
  return {
    next: (value?: unknown) => mapped(iterator.next(value)),
    return: (value?: unknown) =>
      iterator.return?.(value) ?? Promise.resolve({ done: true as const, value: value as A }),
    throw: (error?: unknown) => iterator.throw?.(error) ?? Promise.reject(error),
    [Symbol.asyncIterator]() {
      return this;
    },
  };
}
