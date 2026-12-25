/**
 * What the adapter asks of a push service, and a service in memory that takes every call. Replace
 * the one in memory with `httpService` of `http.ts` when you point the adapter at a real API.
 */

/** One call to the service, as its API has it. */
export interface StarterCall {
  readonly method: "POST" | "PUT" | "DELETE";
  readonly path: string;
  readonly body?: Readonly<Record<string, unknown>>;
}

/** An answer of the service. */
export interface StarterAnswer {
  readonly status: number;
  /** The ID of a message it took. */
  readonly id?: string;
  /** How long it asks to wait. */
  readonly retryAfterMs?: number;
}

/** The service. It rejects when no answer came. */
export type StarterService = (call: StarterCall, signal: AbortSignal) => Promise<StarterAnswer>;

/** A service in memory: it takes every call and numbers the messages. */
export function memoryService(): StarterService {
  let messages = 0;
  return async (_call, signal) => {
    signal.throwIfAborted();
    messages += 1;
    return { status: 200, id: `starter_${messages}` };
  };
}
