/** Calls to Google over `fetch`, each with a time limit of its own. */

/** The `fetch` and the clock of an adapter, and how long one call may take. */
export interface GoogleClient {
  readonly fetch: typeof globalThis.fetch;
  readonly now: () => number;
  readonly timeout: number;
}

/** An answer of Google. `body` is undefined when it was not a JSON object. */
export interface GoogleAnswer {
  readonly status: number;
  readonly retryAfter: string | null;
  readonly body: Readonly<Record<string, unknown>> | undefined;
}

/** One request. */
export interface GoogleRequest {
  readonly url: string;
  readonly method: "POST" | "DELETE";
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: string;
}

/**
 * Makes one call. The text of a failure can hold the address of a device, so none is kept.
 * @param client - The `fetch` and the time limit.
 * @param request - The request.
 * @param signal - The caller's signal, if a caller waits for this call.
 * @returns The answer, or undefined when none came.
 * @throws The reason of `signal` once it is aborted.
 */
export async function callGoogle(
  client: GoogleClient,
  request: GoogleRequest,
  signal?: AbortSignal,
): Promise<GoogleAnswer | undefined> {
  signal?.throwIfAborted();
  const { url, ...init } = request;
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), client.timeout);
  try {
    const response = await client.fetch(url, {
      ...init,
      signal: signal === undefined ? limit.signal : AbortSignal.any([signal, limit.signal]),
    });
    return {
      status: response.status,
      retryAfter: response.headers.get("retry-after"),
      body: objectOf(await response.text()),
    };
  } catch {
    signal?.throwIfAborted();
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
export function retryAfterOf({ retryAfter }: GoogleAnswer, now: number): number {
  if (retryAfter === null) return 0;
  const seconds = Number(retryAfter);
  const wait = Number.isNaN(seconds) ? Date.parse(retryAfter) - now : seconds * 1_000;
  return Number.isFinite(wait) && wait > 0 ? wait : 0;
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
