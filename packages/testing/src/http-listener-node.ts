/**
 * The Node side of `createTestHttpListener`: serves an in-memory application through RelKit's own
 * Node adapter (Hono's Node server with RelKit's fixes), so a test's requests take the same path
 * as production's. This file adds what a test listener needs on top: the URL, the idle timeout,
 * the response's status text, and a close that waits for open requests up to a deadline, then
 * destroys what is left and fails, as the Bun listener does.
 */
import type { Server, ServerResponse } from "node:http";
import { createNodeAdapterServer } from "relkit/runtime/node";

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

/** Upgraded WebSocket connections, which the deadline terminates. */
interface Terminable {
  readonly clients: ReadonlySet<{ terminate(): void }>;
}

/**
 * Starts the Node adapter's server for a Fetch handler and waits until it listens.
 * @param fetch - Handler answering each request.
 * @param options - Hostname (default `127.0.0.1`), port (default 0, any free port) and idle timeout.
 * @returns The listening server, its URL and its stop function.
 */
export async function serveNode(
  fetch: NodeFetchHandler,
  options: NodeListenOptions,
): Promise<NodeListener> {
  const hostname = options.hostname ?? "127.0.0.1";
  const { server, sockets } = createNodeAdapterServer(async (request, bindings) => {
    const response = await fetch(request);
    // Hono writes the status alone; Node then sends this message instead of the standard one.
    const outgoing = (bindings as { readonly outgoing?: ServerResponse }).outgoing;
    if (outgoing !== undefined && response.statusText !== "")
      outgoing.statusMessage = response.statusText;
    return response;
  }, hostname);
  const inFlight = new Set<ServerResponse>();
  server.on("request", (_incoming, outgoing: ServerResponse) => {
    inFlight.add(outgoing);
    outgoing.once("close", () => inFlight.delete(outgoing));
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
  const url = new URL(
    `http://${hostname.includes(":") ? `[${hostname}]` : hostname}:${String(port)}/`,
  );
  return { url, server, stop: (timeoutMs) => stopNode(server, sockets, inFlight, timeoutMs) };
}

/**
 * Stops accepting connections and waits for open requests until the deadline. A response still in
 * flight ends its connection when it finishes instead of keeping it alive, as Bun's stop does.
 * @param server - Listening server.
 * @param sockets - Upgraded WebSocket connections, terminated at the deadline.
 * @param inFlight - Responses not yet finished.
 * @param timeoutMs - Close deadline in milliseconds.
 * @returns Completion, or the listener deadline error after every connection is destroyed.
 */
function stopNode(
  server: Server,
  sockets: Terminable,
  inFlight: ReadonlySet<ServerResponse>,
  timeoutMs: number,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      for (const client of sockets.clients) client.terminate();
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
