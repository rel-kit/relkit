/**
 * Keeps the server running when a client leaves, on Bun before 1.4.1. RelKit streams nearly every
 * answer, because it follows the body to its end for the request record. Answers pass through here
 * on their way to `Bun.serve`: a body that is ready is handed over whole, any other stream ends in a
 * step of its own, and nothing is written once the client has left. Delete this file when RelKit's
 * lowest supported Bun is 1.4.1.
 */

/** The part of a body's reader that is used here. */
type BodyReader = Pick<ReadableStreamDefaultReader<Uint8Array>, "read" | "cancel">;

/**
 * Whether this Bun needs any of this. Bun 1.4.0 corrected the stop, but it still never cancels the
 * source of an answer that comes after its client left; 1.4.1 corrected that too.
 */
const AFFECTED = Bun.semver.order(Bun.version, "1.4.1") < 0;

/** How much of a ready body is read ahead. */
const READY_BYTES = 65_536;

/** The body line `Bun.inspect` prints for text, bytes and files, which Bun sends by itself. */
const NATIVE_BODY = /^ {2}(?:Blob|FileRef|S3Ref) /m;

/**
 * Prepares an answer for `Bun.serve`.
 * @param request - The request it answers.
 * @param response - The answer; its body may already be streaming.
 * @returns The same answer when Bun can send it safely, or one with the same status, headers and
 * bytes whose end is safe to write.
 */
export function safeAnswer(request: Request, response: Response): Response | Promise<Response> {
  if (!AFFECTED || request.method === "HEAD") return response;
  // Reading `body` would turn a file into a stream and lose Bun's fast path. Inspecting it only adds
  // the headers object, so a file slice without headers of its own is a 200 and not Bun's own 206.
  if (NATIVE_BODY.test(Bun.inspect(response))) return response;
  const { body } = response;
  return body === null || body.locked ? response : readAhead(request, response, body.getReader());
}

/**
 * Reads what a body has ready within one event-loop turn.
 * @param request - The request, whose signal tells whether the client already left.
 * @param response - The answer the body belongs to.
 * @param reader - The body's reader, owned from here on.
 * @returns The answer with its complete body, or with a stream of what is read and what follows.
 */
async function readAhead(
  request: Request,
  response: Response,
  reader: BodyReader,
): Promise<Response> {
  const ready: Uint8Array[] = [];
  const turn = nextTurn();
  let size = 0;
  let pending: ReturnType<BodyReader["read"]> | undefined;

  while (size < READY_BYTES) {
    pending = reader.read();
    // A failed read is left pending: the stream below reports it after the bytes before it.
    const read = await Promise.race([pending, turn]).catch(() => undefined);
    if (read === undefined) break;
    if (read.done) {
      if (closesConnection(request)) break;
      return withBody(response, completeBody(ready));
    }
    ready.push(read.value);
    size += read.value.byteLength;
    pending = undefined;
  }

  if (request.signal.aborted) {
    // Bun drops an answer that comes after its client left, and would never cancel the body.
    void reader.cancel(request.signal.reason).catch(() => undefined);
    return withBody(response, null);
  }
  return withBody(response, remainingBody(request.signal, reader, ready, pending));
}

/**
 * Builds a body that is complete before Bun reads it.
 * @param chunks - Every chunk, in order.
 * @returns A closed stream; unlike bytes it adds no `content-type` of its own.
 */
function completeBody(chunks: readonly Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

/**
 * Builds the body of an answer that is still being produced. Once the client has left it gives Bun
 * nothing more, neither bytes nor an end nor an error.
 * @param client - Aborted when the client leaves.
 * @param reader - The source, read one chunk at a time as Bun asks.
 * @param ready - Chunks already read, sent first.
 * @param pending - The read that was under way, when there is one.
 * @returns A stream that ends after its last chunk has left, and that cancels the source.
 */
function remainingBody(
  client: AbortSignal,
  reader: BodyReader,
  ready: Uint8Array[],
  pending: ReturnType<BodyReader["read"]> | undefined,
): ReadableStream<Uint8Array> {
  let next = pending;
  const cancelSource = () => void reader.cancel(client.reason).catch(() => undefined);
  const pull = async (controller: ReadableStreamDefaultController<Uint8Array>) => {
    if (client.aborted) return cancelSource();
    const chunk = ready.shift();
    if (chunk !== undefined) return controller.enqueue(chunk);

    const read = await (next ?? reader.read());
    next = undefined;
    if (client.aborted) return cancelSource();
    if (!read.done) return controller.enqueue(read.value);
    // Ends the body in a later turn than its last chunk.
    await nextTurn();
    await nextTurn();
    if (!client.aborted) controller.close();
  };
  return new ReadableStream(
    {
      pull: (controller) =>
        pull(controller).catch((error: unknown) => {
          if (!client.aborted) throw error;
        }),
      cancel: (reason) => reader.cancel(reason),
    },
    { highWaterMark: 0 },
  );
}

/**
 * Tells whether the connection closes after the answer. The affected versions leave it open until
 * it is idle when such an answer is whole, so it has to stay a stream.
 */
function closesConnection(request: Request): boolean {
  return /\bclose\b/i.test(request.headers.get("connection") ?? "");
}

/** Gives an answer another body and keeps its status and headers. */
function withBody(response: Response, body: ReadableStream<Uint8Array> | null): Response {
  const { status, statusText, headers } = response;
  return new Response(body, { status, statusText, headers });
}

/** Waits until the event loop has gone round once. */
function nextTurn(): Promise<undefined> {
  return new Promise((resolve) => setImmediate(() => resolve(undefined)));
}
