/**
 * Delivers an answer that closes its connection while the client is still sending, on Bun 1.4.0 up
 * to 1.5.0. Those versions close the socket at once, so the client can see a dropped connection
 * instead of the answer; the Node listener has `lingering-close.ts` for the same reason. Here the
 * rest of the body is read and dropped before the answer goes out, within bounds. Delete this file
 * when RelKit's lowest supported Bun is 1.5.0.
 */

/** The part of a body's reader that is used here. */
type BodyReader = Pick<ReadableStreamDefaultReader<Uint8Array>, "read" | "cancel">;

/** Whether this Bun closes the connection before the client has the answer. */
const AFFECTED = Bun.semver.satisfies(Bun.version, ">=1.4.0 <1.5.0");

/** Longest time an answer waits for the rest of the body. */
const LINGER_MS = 500;

/** Most bytes read and dropped for one answer; a client that sends more can still be cut off. */
const LINGER_BYTES = 16 * 1024 * 1024;

/**
 * Runs a handler and, when its answer closes the connection, first drops what is left of the body.
 * @param request - The request as the listener accepted it.
 * @param handle - Produces the answer.
 * @returns The handler's answer, unchanged.
 */
export async function answerThenClose(
  request: Request,
  handle: (request: Request) => Response | Promise<Response>,
): Promise<Response> {
  if (!AFFECTED) return handle(request);
  const upload = request.headers.has("transfer-encoding") ? ownedUpload(request) : undefined;
  const response = await handle(upload?.request ?? request);
  if (!/\bclose\b/i.test(response.headers.get("connection") ?? "")) return response;

  // A handler may send the request's own body back, which nothing has read yet.
  const given = upload?.request ?? request;
  if (given.body === null || given.body === response.body) return response;
  const rest = upload?.cancelled() ? upload.source : unreadBody(given);
  if (rest !== undefined) await dropRest(rest, LINGER_MS - (upload?.silentMs() ?? 0));
  return response;
}

/**
 * Keeps the source of a chunked body here. The body limit reads such a body itself and cancels it,
 * after which nothing could read the rest, so the handler gets a stream it can cancel on its own.
 * Bun does not know the new request, so `server.requestIP` gives no address for it.
 * @param request - The accepted request.
 * @returns A request with the same URL, method, headers and signal; the reader of the source, to
 * use only once the handler has cancelled its stream, since a copy of the request may still read
 * it; and how long the read under way has waited for the client. Nothing without a body or a
 * valid URL.
 */
function ownedUpload(request: Request) {
  // A request refused for its `Host` can have a URL that no request can be built from.
  if (request.body === null || !URL.canParse(request.url)) return undefined;
  const source = request.body.getReader();
  let cancelled = false;
  let waitingSince: number | undefined;
  const body = new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        waitingSince = performance.now();
        const part = await source.read();
        waitingSince = undefined;
        if (cancelled) return;
        if (part.done) controller.close();
        else controller.enqueue(part.value);
      },
      cancel() {
        cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  const { method, headers, signal } = request;
  return {
    request: new Request(request.url, { method, headers, signal, body }),
    source,
    cancelled: () => cancelled,
    silentMs: () => (waitingSince === undefined ? 0 : performance.now() - waitingSince),
  };
}

/** Takes the body of a request that nothing has read, or nothing when it is taken or absent. */
function unreadBody(request: Request): BodyReader | undefined {
  if (request.body === null || request.body.locked) return undefined;
  return request.body.getReader();
}

/**
 * Reads a body to its end or to a bound, whichever comes first, and keeps none of it.
 * @param reader - The body's reader, owned from here on.
 * @param waitMs - Longest time to read.
 */
async function dropRest(reader: BodyReader, waitMs: number): Promise<void> {
  const cancel = () => void reader.cancel().catch(() => undefined);
  // Ends a waiting read. Racing each read against one timer would keep every chunk until it fires.
  const timer = setTimeout(cancel, Math.max(0, waitMs));
  try {
    for (let dropped = 0; dropped < LINGER_BYTES;) {
      const part = await reader.read();
      if (part.done) break;
      dropped += part.value.byteLength;
    }
  } catch {
    // The client has left, so there is no one to answer.
  } finally {
    clearTimeout(timer);
    cancel();
  }
}
