import type { RuntimeProcesses } from "relkit/runtime";
import { runtime } from "../runtime/index.js";
import { Context, Deferred, Effect, Exit, Layer, Option, Ref } from "effect";
import { cliAdapterError, cliPromise, cliTry } from "../cli-errors.js";
import { observeCli } from "../cli-runtime.js";
import { CliCleanup, cleanupEffect } from "../services/cleanup.service.js";
import { missingRuntime, stopTimeout } from "./start-failure.js";
import { createServerOutput, keepServerLine } from "./start-output.js";
import type { StartProcessOperations } from "./start.types.js";
import type { OwnedStartedProcess } from "./start-process.types.js";

/** Milliseconds to wait for the exited process's output streams to close. */
const OUTPUT_GRACE_MS = 1_000;

/** Native production child capability; each spawn requires an explicit lifetime scope. */
export class CliStartProcess extends Context.Service<CliStartProcess, StartProcessOperations>()(
  "relkit/cli/StartProcess",
) {}

/**
 * Captures the selected native spawn boundary without starting a child.
 * @param spawn - The runtime adapter's spawn or a contract-compatible test adapter.
 * @returns A Layer requiring cleanup authority; individual children require caller Scope.
 */
export function startProcessLive(spawn: RuntimeProcesses["spawn"] = runtime.processes.spawn) {
  return Layer.effect(
    CliStartProcess,
    Effect.gen(function* () {
      const cleanup = yield* CliCleanup;
      return CliStartProcess.of({
        spawn: Effect.fn("StartProcess.spawn")(
          function* (request) {
            const stopping = yield* Ref.make(false);
            const stopped = yield* Deferred.make<
              void,
              import("../cli-errors.js").CliAdapterError
            >();
            const drains = yield* Ref.make<readonly Promise<void>[]>([]);
            const owned = yield* Effect.acquireRelease(
              cliTry("start.spawn", () => ({
                child: spawn(request.command, {
                  cwd: request.cwd,
                  env: { ...request.environment },
                  stdin: "ignore",
                  stdout: "pipe",
                  stderr: "pipe",
                }),
                stopping,
                stopped,
                drains,
              })).pipe(Effect.mapError((error) => missingRuntime(error, request.command))),
              (owned) =>
                cleanupEffect(
                  "start.process.release",
                  stopOwnedEffect(owned, request.stopTimeoutMs),
                ).pipe(Effect.provideService(CliCleanup, cleanup)),
            );
            // Only piped output belongs to this owner. A compatible custom spawn may
            // inherit either stream; that borrowed terminal has no reader to release.
            // Pipe failures are observed immediately and release joins their receipts.
            // Output goes to the caller's line sinks when given. Its end is kept for a failure.
            const output = createServerOutput(request.output !== undefined);
            const streams = [
              [owned.child.stdout, request.output?.stdout],
              [owned.child.stderr, request.output?.stderr],
            ] as const;
            yield* Effect.forEach(
              streams.filter(
                (entry): entry is readonly [ReadableStream<Uint8Array>, (typeof entry)[1]] =>
                  entry[0] instanceof ReadableStream,
              ),
              ([stream, sink]) =>
                cliTry("start.readers", () => {
                  const drained = stream.pipeTo(
                    lineSink((line) => {
                      keepServerLine(output, line);
                      sink?.(line);
                    }),
                  );
                  void drained.catch(() => undefined);
                  return drained;
                }).pipe(
                  Effect.tap((receipt) => Ref.update(drains, (previous) => [...previous, receipt])),
                  Effect.uninterruptible,
                ),
              { discard: true },
            );
            const settledOutput = Ref.get(drains).pipe(
              Effect.flatMap((receipts) => Effect.promise(() => Promise.allSettled(receipts))),
              Effect.timeoutOption(OUTPUT_GRACE_MS),
              Effect.as(output),
            );

            return {
              child: owned.child,
              output,
              settledOutput,
              stop: stopOwnedEffect(owned, request.stopTimeoutMs),
            };
          },
          (effect) => observeCli("start.process.spawn", effect),
        ),
      });
    }),
  );
}

/**
 * Splits a child's byte stream into lines for a line-oriented sink.
 * @param write - Borrowed sink receiving each line without its newline.
 * @returns A writable that also passes on a last line with no trailing newline.
 */
export function lineSink(write: (line: string) => void): WritableStream<Uint8Array> {
  const decoder = new TextDecoder();
  let pending = "";
  const emit = (text: string) => {
    pending += text;
    const lines = pending.split(/\r?\n/);
    pending = lines.pop() ?? "";
    for (const line of lines) write(line);
  };
  return new WritableStream<Uint8Array>({
    write(chunk) {
      emit(decoder.decode(chunk, { stream: true }));
    },
    close() {
      emit(decoder.decode());
      if (pending !== "") write(pending);
      pending = "";
    },
  });
}

/**
 * Elects one finite shutdown owner and publishes its full completion to every waiter.
 * @param owned - Child and completion state installed before startup.
 * @param timeoutMs - Grace period before SIGKILL.
 * @returns A lazy shared stop, retaining cleanup failures in the typed channel.
 */
const stopOwnedEffect = Effect.fn("StartProcess.stop")(
  function* (owned: OwnedStartedProcess, timeoutMs: number) {
    const already = yield* Ref.getAndSet(owned.stopping, true);
    if (already) return yield* Deferred.await(owned.stopped);
    const exit = yield* Effect.exit(
      Effect.gen(function* () {
        if (owned.child.exitCode === null)
          yield* cliTry("start.terminate", () => owned.child.kill("SIGTERM"));
        const graceful = yield* cliPromise("start.exit", () => owned.child.exited).pipe(
          Effect.interruptible,
          Effect.timeoutOption(timeoutMs),
        );
        if (Option.isNone(graceful) && owned.child.exitCode === null) {
          yield* cliTry("start.kill", () => owned.child.kill("SIGKILL"));
          const reaped = yield* cliPromise("start.reap", () => owned.child.exited).pipe(
            Effect.interruptible,
            Effect.timeoutOption(5_000),
          );
          if (Option.isNone(reaped))
            return yield* Effect.fail(
              cliAdapterError(
                "start.reap",
                stopTimeout("The server still runs after it was asked to stop and then killed."),
              ),
            );
        }
        const readers = yield* Ref.get(owned.drains);
        const drained = yield* Effect.forEach(
          readers,
          (receipt) => cliPromise("start.drain", () => receipt),
          { concurrency: 2, discard: true },
        ).pipe(Effect.interruptible, Effect.timeoutOption(5_000));
        if (Option.isNone(drained))
          return yield* Effect.fail(
            cliAdapterError(
              "start.drain",
              stopTimeout("The server ended, but a process it started still holds its output."),
            ),
          );
      }),
    );
    yield* Deferred.done(owned.stopped, exit);
    if (Exit.isFailure(exit)) return yield* Effect.failCause(exit.cause);
  },
  (effect) => observeCli("start.process.stop", effect.pipe(Effect.uninterruptible)),
);
