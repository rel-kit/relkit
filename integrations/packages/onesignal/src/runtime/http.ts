/** Calls to OneSignal over `fetch`, each with a time limit of its own. */

/** Where the API is. */
export const API = "https://api.onesignal.com";
/** The headers of every call, beside its key. */
export const JSON_HEADERS = { "content-type": "application/json" } as const;

/** The `fetch` and the clock of an adapter, and how long one call may take. */
export interface OneSignalClient {
  readonly fetch: typeof globalThis.fetch;
  readonly now: () => number;
  readonly timeout: number;
}

/** An answer of OneSignal. `body` is undefined when it was not a JSON object. */
export interface OneSignalAnswer {
  readonly status: number;
  readonly retryAfter: string | null;
  readonly body: Readonly<Record<string, unknown>> | undefined;
}

/** One request. */
export interface OneSignalRequest {
  readonly url: string;
  readonly method: "POST" | "PATCH" | "DELETE";
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: string;
}

/**
 * Makes one call. The text of a failure can hold the ID of a user, so none is kept.
 * @param client - The `fetch` and the time limit.
 * @param request - The request.
 * @param signal - The caller's signal.
 * @returns The answer, or undefined when none came.
 * @throws The reason of `signal` once it is aborted.
 */
export async function callOneSignal(
  client: OneSignalClient,
  request: OneSignalRequest,
  signal: AbortSignal,
): Promise<OneSignalAnswer | undefined> {
  signal.throwIfAborted();
  const { url, ...init } = request;
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), client.timeout);
  try {
    const response = await client.fetch(url, {
      ...init,
      signal: AbortSignal.any([signal, limit.signal]),
    });
    return {
      status: response.status,
      retryAfter: response.headers.get("retry-after"),
      body: objectOf(await response.text()),
    };
  } catch {
    signal.throwIfAborted();
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reads how long an answer asks to wait: seconds, or a date.
 * @param answer - The answer.
 * @param now - The time, in milliseconds.
 * @returns Milliseconds, or 0 when it names no time to come.
 */
export function retryAfterOf({ retryAfter }: OneSignalAnswer, now: number): number {
  if (retryAfter === null) return 0;
  const seconds = Number(retryAfter);
  const wait = Number.isNaN(seconds) ? Date.parse(retryAfter) - now : seconds * 1_000;
  return Number.isFinite(wait) && wait > 0 ? wait : 0;
}

/**
 * Waits between two calls.
 * @param milliseconds - How long.
 * @param signal - The caller's signal.
 * @throws The reason of `signal` once it is aborted.
 */
export function pause(milliseconds: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason as Error);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, milliseconds);
    signal.addEventListener("abort", stop, { once: true });
  });
}

/** Whether a value is an object with named fields. */
export function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function objectOf(text: string): Readonly<Record<string, unknown>> | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return isObject(value) ? value : undefined;
  } catch {
    return undefined;
  }
}
