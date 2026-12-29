import { API_BASE_PATH } from "relkit/contracts";
import { Clock, Effect } from "effect";
import { cliAdapterError, cliPromise, type CliAdapterError } from "../cli-errors.js";
import { observeCli } from "../cli-runtime.js";
import { exitedBeforeReady, notReady } from "./start-failure.js";
import { CliStartNative } from "./start-native.service.js";
import type { HealthCheckedServer } from "./start.types.js";

/** Milliseconds between two health checks. */
const POLL_MS = 25;

/**
 * Polls idempotent live/ready endpoints until their shared clock deadline.
 * @param hostname - Bind address.
 * @param port - Actual allocated port.
 * @param timeoutMs - Positive readiness deadline.
 * @param server - Its process, checked before every request, and what it printed.
 * @returns Lazy readiness; interruption cancels the in-flight fetch and stops polling.
 */
export const waitForStartHealthEffect = Effect.fn("Start.health")(
  function* (hostname: string, port: number, timeoutMs: number, server: HealthCheckedServer) {
    const native = yield* CliStartNative;
    const deadline = (yield* Clock.currentTimeMillis) + timeoutMs;
    let lastError: CliAdapterError | undefined;
    while ((yield* Clock.currentTimeMillis) < deadline) {
      yield* requireRunning(server);
      const remaining = deadline - (yield* Clock.currentTimeMillis);
      const ready = yield* Effect.gen(function* () {
        const live = yield* native.health(`http://${hostname}:${port}${API_BASE_PATH}/health/live`);
        const ready = yield* native.health(
          `http://${hostname}:${port}${API_BASE_PATH}/health/ready`,
        );
        // It answers, so an earlier refused connection says nothing about it any more.
        lastError = undefined;
        return live && ready;
      }).pipe(
        Effect.catchTag("CliAdapterError", (error) => {
          lastError = error;
          return Effect.succeed(false);
        }),
        Effect.timeoutOption(Math.max(1, remaining)),
      );
      if (ready._tag === "Some" && ready.value) return;
      // A request that hung was accepted; the short one at the deadline tells nothing.
      if (ready._tag === "None" && remaining > POLL_MS) lastError = undefined;
      const delay = deadline - (yield* Clock.currentTimeMillis);
      if (delay > 0) yield* Effect.sleep(Math.min(POLL_MS, delay));
    }
    yield* requireRunning(server);
    return yield* Effect.fail(
      cliAdapterError("start.health", notReady(timeoutMs, lastError, server.output)),
    );
  },
  (effect) => observeCli("start.health.wait", effect),
);

/** Fails once the process ended; the status of one that a signal ended comes only with its exit. */
const requireRunning = Effect.fnUntraced(function* ({ child, settledOutput }: HealthCheckedServer) {
  if (child.exitCode === null && child.signalCode === null) {
    return;
  }

  const exitCode = yield* cliPromise("start.health.exit", () => child.exited);

  return yield* cliAdapterError("start.health", exitedBeforeReady(exitCode, yield* settledOutput));
});
