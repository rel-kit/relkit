/**
 * Read-your-writes across requests for the generated client (Labs). The server returns a causal
 * token in the `relkit-causal-token` header after a request's write commits; this fetch keeps the
 * latest one per client and sends it on every later request, so a function with
 * `databaseAccess: "read"` reads from a replica only once it has the client's writes. A browser also
 * carries the token in the `relkit_causal` cookie.
 * @experimental Labs: read replicas can change in any release.
 */

/** The request and response header of the token. */
const CAUSAL_HEADER = "relkit-causal-token";

/**
 * Wraps a client's fetch so it keeps and sends the causal token.
 * @typeParam Options - The client options.
 * @param options - The client options, with an optional `fetch`.
 * @returns The options with the wrapped fetch.
 */
export function withCausalFetch<Options extends { readonly fetch?: typeof globalThis.fetch }>(
  options: Options,
): Options {
  let token: string | undefined;
  const fetcher = async (input: Request | string | URL, init?: RequestInit): Promise<Response> => {
    const base = options.fetch ?? globalThis.fetch;
    const source = init?.headers ?? (input instanceof Request ? input.headers : undefined);
    const headers = new Headers(source);
    if (token !== undefined && !headers.has(CAUSAL_HEADER)) headers.set(CAUSAL_HEADER, token);
    const response = await base(input, { ...init, headers });
    const next = response.headers.get(CAUSAL_HEADER);
    if (next !== null && next !== "") token = next;
    return response;
  };
  return { ...options, fetch: fetcher as typeof globalThis.fetch };
}
