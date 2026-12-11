/**
 * The Node side of `createTestHttpListener`: serves an in-memory application on a real `node:http`
 * socket. Each incoming request becomes a Fetch `Request` whose signal aborts when the client
 * disconnects; the application's `Response` is written back with its status, headers (every
 * `Set-Cookie` kept) and streamed body. Closing stops new connections, waits for open requests up to
 * the deadline, then destroys what is left and fails, as the Bun listener does.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

/** Fetch-style handler the listener calls for every request. */
export type NodeFetchHandler = (request: Request) => Response | Promise<Response>;

/** Socket options the Node listener honours, with Bun's meaning. */
export interface NodeListenOptions {
  readonly hostname?: string;
  readonly port?: number;
  /** Seconds a connection may stay idle before it is closed; 0 never closes it. */
  readonly idleTimeout?: number;
}

/** A listening `node:http` server and how to stop it. */
export interface NodeListener {
  readonly url: URL;
  readonly server: Server;
  /** Stops the server within `timeoutMs`, or forces it closed and rejects. */
  readonly stop: (timeoutMs: number) => Promise<void>;
}

/**
 * Starts a `node:http` server for a Fetch handler and waits until it listens.
 * @param fetch - Handler answering each request.
 * @param options - Hostname (default `127.0.0.1`), port (default 0, any free port) and idle timeout.
 * @returns The listening server, its URL and its stop function.
 */
export async function serveNode(
  fetch: NodeFetchHandler,
  options: NodeListenOptions,
): Promise<NodeListener> {
  const hostname = options.hostname ?? "127.0.0.1";
  let base = new URL("http://127.0.0.1/");
  const inFlight = new Set<ServerResponse>();
  const server = createServer((incoming, outgoing) => {
    inFlight.add(outgoing);
    outgoing.once("close", () => inFlight.delete(outgoing));
    void respond(fetch, incoming, outgoing, base);
  });
  if (options.idleTimeout !== undefined) server.setTimeout(options.idleTimeout * 1_000);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 0, hostname, () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : options.port;
  // Like Bun's `server.url`: the hostname as given, an IPv6 address in brackets.
  base = new URL(`http://${hostname.includes(":") ? `[${hostname}]` : hostname}:${String(port)}/`);
  return { url: base, server, stop: (timeoutMs) => stopNode(server, inFlight, timeoutMs) };
}

/**
 * Answers one request; a handler failure becomes a 500, or ends the stream once headers are out.
 * @param fetch - Application handler.
 * @param incoming - Node request.
 * @param outgoing - Node response.
 * @param base - Listener origin that relative request URLs resolve against.
 * @returns Completion once the response is written or the client has gone.
 */
async function respond(
  fetch: NodeFetchHandler,
  incoming: IncomingMessage,
  outgoing: ServerResponse,
  base: URL,
): Promise<void> {
  const disconnected = new AbortController();
  outgoing.once("close", () => {
    if (!outgoing.writableFinished) disconnected.abort();
  });
  try {
    const response = await fetch(toRequest(incoming, disconnected.signal, base));
    await writeResponse(response, outgoing);
  } catch (error) {
    if (outgoing.headersSent) outgoing.destroy(error instanceof Error ? error : undefined);
    else if (!outgoing.destroyed) outgoing.writeHead(500).end();
  }
}

/**
 * Builds the Fetch request for a Node request; a body streams for every method but GET and HEAD.
 * @param incoming - Node request.
 * @param signal - Aborts when the client disconnects.
 * @param base - Listener origin.
 * @returns The Fetch request.
 */
function toRequest(incoming: IncomingMessage, signal: AbortSignal, base: URL): Request {
  const headers = new Headers();
  for (let index = 0; index + 1 < incoming.rawHeaders.length; index += 2)
    headers.append(incoming.rawHeaders[index]!, incoming.rawHeaders[index + 1]!);
  const method = incoming.method ?? "GET";
  const url = new URL(incoming.url ?? "/", base).href;
  if (method === "GET" || method === "HEAD") return new Request(url, { method, headers, signal });
  // Pulled chunk by chunk, so a slow reader slows the socket instead of buffering the body.
  const chunks: AsyncIterator<Buffer> = incoming[Symbol.asyncIterator]();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await chunks.next();
      if (next.done === true) controller.close();
      else controller.enqueue(new Uint8Array(next.value));
    },
    cancel: () => void incoming.destroy(),
  });
  // `duplex: "half"` is how Fetch accepts a streamed request body.
  return new Request(url, { method, headers, signal, body, duplex: "half" } as RequestInit);
}

/**
 * Writes a Fetch response to a Node response, flushing headers before a streamed body.
 * @param response - Application response.
 * @param outgoing - Node response.
 * @returns Completion once the body is written.
 */
async function writeResponse(response: Response, outgoing: ServerResponse): Promise<void> {
  const headers: Record<string, string | string[]> = {};
  response.headers.forEach((value, name) => {
    if (name !== "set-cookie") headers[name] = value;
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) headers["set-cookie"] = cookies;
  outgoing.writeHead(response.status, response.statusText, headers);
  if (response.body === null) {
    outgoing.end();
    return;
  }
  outgoing.flushHeaders();
  const reader = response.body.getReader();
  // A client that leaves cancels the body, which ends the application's stream.
  outgoing.once("close", () => void reader.cancel().catch(() => undefined));
  for (;;) {
    const { done, value } = await reader.read();
    if (done || outgoing.destroyed) break;
    if (!outgoing.write(value)) await drained(outgoing);
  }
  if (!outgoing.destroyed) outgoing.end();
}

/**
 * Waits until a Node response can take more data, or is closed.
 * @param outgoing - Node response whose buffer is full.
 * @returns Completion on `drain` or `close`.
 */
function drained(outgoing: ServerResponse): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      outgoing.off("drain", done);
      outgoing.off("close", done);
      resolve();
    };
    outgoing.once("drain", done);
    outgoing.once("close", done);
  });
}

/**
 * Stops accepting connections and waits for open requests until the deadline. A response still in
 * flight ends its connection when it finishes instead of keeping it alive, as Bun's stop does.
 * @param server - Listening server.
 * @param inFlight - Responses not yet finished.
 * @param timeoutMs - Close deadline in milliseconds.
 * @returns Completion, or the listener deadline error after every connection is destroyed.
 */
function stopNode(
  server: Server,
  inFlight: ReadonlySet<ServerResponse>,
  timeoutMs: number,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      server.closeAllConnections();
      reject(new Error(`HTTP listener close exceeded ${String(timeoutMs)}ms`));
    }, timeoutMs);
    server.close(() => {
      clearTimeout(timer);
      resolve();
    });
    // Keep-alive connections with no request in flight would otherwise hold the close open.
    server.closeIdleConnections();
    for (const response of inFlight) {
      if (!response.headersSent) response.shouldKeepAlive = false;
      response.once("finish", () => setImmediate(() => server.closeIdleConnections()));
    }
  });
}
