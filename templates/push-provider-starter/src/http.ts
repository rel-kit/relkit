/**
 * The service over `fetch`. The in-memory adapter does not use it; start here when you point the
 * adapter at a real API.
 */
import type { StarterService } from "./service.js";

/** Where the API is and the headers every call carries, such as `authorization`. */
export interface HttpServiceOptions {
  readonly baseUrl: string;
  readonly headers: Readonly<Record<string, string>>;
  /** The `fetch` a test replaces. */
  readonly fetch?: typeof globalThis.fetch;
}

/**
 * Makes each call with `fetch`. An error answer keeps its status and drops its text, since a provider
 * may repeat the token or the message in it.
 * @param options - The API and its headers.
 * @returns The service.
 */
export function httpService(options: HttpServiceOptions): StarterService {
  const send = options.fetch ?? globalThis.fetch;
  return async ({ method, path, body }, signal) => {
    const response = await send(options.baseUrl + path, {
      method,
      headers: { ...options.headers, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal,
    });
    const id = idIn(await response.text());
    const retryAfterMs = waitOf(response.headers.get("retry-after"));
    return {
      status: response.status,
      ...(id === undefined ? {} : { id }),
      ...(retryAfterMs > 0 ? { retryAfterMs } : {}),
    };
  };
}

/** The milliseconds a `Retry-After` asks to wait: it has seconds or a date. 0 when it has neither. */
function waitOf(retryAfter: string | null): number {
  if (retryAfter === null) return 0;
  const seconds = Number(retryAfter);
  const wait = Number.isNaN(seconds) ? Date.parse(retryAfter) - Date.now() : seconds * 1_000;
  return Number.isFinite(wait) ? wait : 0;
}

/** The ID of the message, from an answer such as `{ "id": "msg_1" }`. */
function idIn(text: string): string | undefined {
  try {
    const { id } = JSON.parse(text) as { readonly id?: unknown };
    return typeof id === "string" ? id : undefined;
  } catch {
    return undefined;
  }
}
