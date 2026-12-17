/**
 * The bounds of a registry read (design D28 to D30, Labs): how long one GET may take, how long the
 * provenance warning waits, and how many tarball bytes are read. They are an ambient reference with
 * safe defaults, so no command needs a new requirement and a test can shorten them. A tarball is
 * streamed with a running byte count and stops past its bound, even when the answer is chunked.
 */
import { Context, Duration, Effect, Ref, Stream } from "effect";
import { cliAdapterError } from "../cli-errors.js";

/**
 * The bounds of a registry read.
 * @experimental
 */
export interface RegistryLimitsValue {
  /** How long one GET may take, answer and body included. */
  readonly request: Duration.Duration;
  /** How long the provenance warning waits before it says it could not check. */
  readonly provenance: Duration.Duration;
  /** The most tarball bytes read. */
  readonly tarballBytes: number;
}

/**
 * The bounds in effect; the default is 30 seconds a GET, 5 seconds for provenance and 64 MiB.
 * @experimental
 */
export const RegistryLimits = Context.Reference<RegistryLimitsValue>("relkit/cli/RegistryLimits", {
  defaultValue: () => ({
    request: Duration.seconds(30),
    provenance: Duration.seconds(5),
    tarballBytes: 64 * 1024 * 1024,
  }),
});

/**
 * Reads a response body's bytes, stopping as soon as more than the bound has arrived.
 * @param response - The response whose body this read owns.
 * @param maximumBytes - The most bytes admitted.
 * @returns The bytes, or a typed failure past the bound or on a read error; the body is cancelled.
 * @experimental
 */
export const boundedBytesEffect = Effect.fn("Imports.boundedBytes")(function* (
  response: Response,
  maximumBytes: number,
) {
  const tooLarge = () =>
    cliAdapterError("http.limit", new Error("The tarball is larger than its byte limit."));
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maximumBytes) return yield* Effect.fail(tooLarge());
  const body = response.body;
  if (body === null) return new Uint8Array();
  const size = yield* Ref.make(0);
  const chunks = yield* Stream.fromReadableStream({
    evaluate: () => body,
    // Without releaseLockOnEnd the stream cancels the body when it ends or fails.
    onError: (cause) => cliAdapterError("http.read", cause),
  }).pipe(
    Stream.mapEffect((chunk) =>
      Ref.updateAndGet(size, (total) => total + chunk.byteLength).pipe(
        Effect.flatMap((total) =>
          total > maximumBytes ? Effect.fail(tooLarge()) : Effect.succeed(chunk),
        ),
      ),
    ),
    Stream.runCollect,
  );
  const bytes = new Uint8Array(yield* Ref.get(size));
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
});
