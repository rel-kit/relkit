/** A local HTTP stub of an email provider's API that records every request. */

/** One request as the stub received it. */
export interface StubRequest {
  readonly method: string;
  readonly path: string;
  readonly headers: Headers;
  readonly body: unknown;
}

/** What the stub answers next, beside its default answers. */
export type StubFailure = { readonly status: number } | { readonly network: true };

/** The running stub. */
export interface Stub {
  readonly url: string;
  readonly requests: StubRequest[];
  /** `fetch` for the provider: after `failNext({ network: true })` its next call reaches a port
   * that closes the connection without answering. */
  readonly fetch: typeof globalThis.fetch;
  failNext(failure: StubFailure): void;
  answer(handler: (request: StubRequest) => Response | undefined): void;
  stop(): Promise<void>;
}

/**
 * Starts a stub on a free local port.
 * @param fallback - The default answer for a request no test answer takes.
 * @returns The stub.
 */
export function startStub(fallback: (request: StubRequest) => Response): Stub {
  const requests: StubRequest[] = [];
  let failure: StubFailure | undefined;
  let handler: ((request: StubRequest) => Response | undefined) | undefined;
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: async (incoming) => {
      const url = new URL(incoming.url);
      const text = await incoming.text();
      const request: StubRequest = {
        method: incoming.method,
        path: url.pathname,
        headers: incoming.headers,
        body: text === "" ? undefined : JSON.parse(text),
      };
      requests.push(request);
      const next = failure;
      failure = undefined;
      if (next !== undefined && "status" in next)
        return Response.json(
          { name: "stub_error", message: "Refused by the stub" },
          { status: next.status },
        );
      return handler?.(request) ?? fallback(request);
    },
  });
  // A port that accepts a connection and closes it at once: a dropped connection.
  const closer = Bun.listen({
    hostname: "127.0.0.1",
    port: 0,
    socket: { open: (socket) => void socket.end(), data: () => undefined },
  });
  const url = `http://127.0.0.1:${server.port}`;
  const fetch = ((input: string | URL | Request, init?: RequestInit) => {
    if (failure === undefined || !("network" in failure)) return globalThis.fetch(input, init);
    failure = undefined;
    const target = String(input instanceof Request ? input.url : input);
    return globalThis.fetch(target.replace(url, `http://127.0.0.1:${closer.port}`), init);
  }) as typeof globalThis.fetch;
  return {
    url,
    requests,
    fetch,
    failNext: (next) => {
      failure = next;
    },
    answer: (next) => {
      handler = next;
    },
    stop: async () => {
      closer.stop(true);
      await server.stop(true);
    },
  };
}
