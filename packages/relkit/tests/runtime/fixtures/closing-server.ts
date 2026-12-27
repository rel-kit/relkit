/**
 * Serves answers that close their connection before the request body was read, through the Bun
 * adapter's source, for `bun-closing-answer.test.ts`.
 */
import { bunRuntime } from "../../../src/runtime/bun/index.js";
import { earlyResponseHandler } from "../../runtime-hono/early-response-app.ts";

const application = earlyResponseHandler();

/** The ways a handler sends the request's own body back. */
const COPIES: Record<string, ((request: Request) => ReadableStream | null) | undefined> = {
  "/copy/same": (request) => request.body,
  "/copy/clone": (request) => request.clone().body,
  "/copy/rewrapped": (request) => new Request(request, { headers: { "x-copy": "1" } }).body,
};

const server = await bunRuntime.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: (request) => {
    const copied = COPIES[new URL(request.url).pathname];
    return copied === undefined
      ? application(request)
      : new Response(copied(request), { headers: { connection: "close" } });
  },
});
process.send?.({ port: server.port });
