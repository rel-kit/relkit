/**
 * Client of the warm development checker (`dev-check-worker`). The first check forks the
 * worker in its own process group with the project root as working directory; later checks
 * reuse it, so module evaluation stays warm across saves. Checks are sent one at a time and
 * answered in order. A worker that exits fails the pending check with its stderr tail and
 * is replaced by the next check. `close` kills the whole group, which also reaps the warm
 * evaluator the worker started, and waits for the worker to exit.
 */
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Effect, Layer, Schema, Semaphore } from "effect";
import { cliPromise, cliTry } from "../cli-errors.js";
import { failWith } from "../cli-failure.js";
import { observeCli, runCliEffect } from "../cli-runtime.js";
import { devCheckResponseSchema } from "./dev-check.schemas.js";
import type { CheckResult } from "./check-result.js";
import type { DevCheckRequest, DevCheckSeed } from "./dev-check.types.js";
import type { ReportedSpan } from "../timings/timings.types.js";
import { activeTimings, recordReportedSpans } from "../timings/timings.service.js";
import { timingsOriginEnvironment } from "../timings/timings-process.js";
import type { DevChecker, DevCheckerWorker } from "./dev-check-client.types.js";
import { nodeTypeScriptFlags, runtime } from "../runtime/index.js";
export type { DevChecker } from "./dev-check-client.types.js";

/**
 * Creates a lazily started warm checker.
 * @returns Check and close operations.
 */
export function createDevChecker(): DevChecker {
  let worker: DevCheckerWorker | undefined;
  let nextId = 0;
  let reimported: readonly string[] = [];
  // A cached start's seed, sent to the worker before its first check (design D6).
  let seed: DevCheckSeed | undefined;
  // Whether the running worker has checked once: its first check loads the check code, starts
  // the warm evaluator and imports the seeded modules, which a warm-up does ahead of the saves.
  let warmed = false;
  const serial = Semaphore.makeUnsafe(1);
  const close = Effect.promise(async () => {
    const owned = worker;
    worker = undefined;
    if (owned !== undefined) await stopWorker(owned);
  });
  /** Starts the worker for a root, seeded when a cached start left a seed for it. */
  const ready = Effect.fn("Dev.checkWorker")(function* (projectRoot: string) {
    if (worker !== undefined && worker.root === projectRoot && !worker.exited) return worker;
    yield* close;
    const started = yield* observeCli(
      "dev.compiler.spawn",
      cliTry("dev.compiler.spawn", () => startWorker(projectRoot)),
    );
    worker = started;
    warmed = false;
    const pending = seed?.projectRoot === projectRoot ? seed : undefined;
    seed = undefined;
    if (pending !== undefined) {
      nextId += 1;
      const id = nextId;
      yield* cliPromise("dev.compiler.seed", () => started.request({ id, seed: pending }));
    }
    return started;
  });
  /** Runs one check in the worker; a warm-up keeps the last save's `reimported`. */
  const request = Effect.fn("Dev.checkOnce")(function* (message: DevCheckRequest, warmUp: boolean) {
    const owned = yield* ready(message.projectRoot);
    nextId += 1;
    const id = nextId;
    const timings = (yield* activeTimings) !== undefined;
    const response = yield* cliPromise("dev.compiler.check", () =>
      owned.request({ ...message, id, ...(timings ? { timings } : {}) }),
    );
    warmed = true;
    let spans: readonly ReportedSpan[] = [];
    const result = yield* cliTry("dev.compiler.result", (): CheckResult => {
      if (!Schema.is(devCheckResponseSchema)(response))
        throw new TypeError("Development compiler returned an invalid response.");
      if ("error" in response) throw failWith(response.error);
      if (!warmUp) reimported = response.reimported ?? [];
      spans = response.timings ?? [];
      return response.result;
    });
    // The worker's spans nest under this check's span, measured from the same origin.
    yield* recordReportedSpans(spans);

    return result;
  });
  const check = Effect.fn("Dev.check")(
    (message: DevCheckRequest) => request(message, false),
    (effect) => observeCli("dev.compiler.check", serial.withPermits(1)(effect)),
  );
  const prime = (next: DevCheckSeed) =>
    Effect.sync(() => {
      seed = next;
    });
  // Starts and seeds the worker, then checks once with nothing changed, so the first save
  // takes the warm path; a worker that already checked a save is warm and checks nothing.
  const warm = (projectRoot: string) =>
    serial.withPermits(1)(
      Effect.gen(function* () {
        const owned = yield* ready(projectRoot);
        if (warmed && worker === owned) return;
        yield* observeCli(
          "dev.compiler.warm",
          request({ projectRoot, generationId: "dev-warm" }, true),
        );
      }),
    );
  return { check, close, prime, warm, reimported: () => reimported };
}

/**
 * Checks once in a checker of its own, at the public Promise boundary.
 * @param request - Project root and generation identity.
 * @param signal - Cancels the check; the worker group is killed either way.
 * @returns The check result after the worker and its evaluator have been reaped.
 * @throws The cancellation reason when cancelled, or the worker failure.
 */
export async function checkDevProject(
  request: DevCheckRequest,
  signal?: AbortSignal,
): Promise<CheckResult> {
  const checker = createDevChecker();
  try {
    return await runCliEffect(checker.check(request), Layer.empty, signal);
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    throw error;
  } finally {
    await runCliEffect(checker.close, Layer.empty);
  }
}

/**
 * Forks the worker and wires its response channel.
 * @param root - Project root and working directory.
 * @returns The running worker.
 */
function startWorker(root: string): DevCheckerWorker {
  const extension = import.meta.url.endsWith(".ts") ? "ts" : "js";
  const entry = fileURLToPath(new URL(`./dev-check-worker.${extension}`, import.meta.url));
  const grouped = process.platform !== "win32";
  const child = fork(entry, [], {
    execPath: process.execPath,
    execArgv: workerFlags(),
    cwd: root,
    detached: grouped,
    stdio: ["ignore", "ignore", "pipe", "ipc"],
    env: { ...process.env, ...timingsOriginEnvironment() },
  });
  let stderr = "";
  const waiting = new Map<
    number,
    { resolve: (value: object) => void; reject: (error: Error) => void }
  >();
  const state: DevCheckerWorker = {
    root,
    child,
    grouped,
    exited: false,
    request: (message) =>
      new Promise<object>((resolve, reject) => {
        waiting.set(message.id, { resolve, reject });
        child.send(message, (error) => {
          if (error) {
            waiting.delete(message.id);
            reject(error);
          }
        });
      }),
  };
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr = `${stderr}${chunk.toString()}`.slice(-8_192);
  });
  child.on("message", (message: { readonly id?: number }) => {
    const entry = typeof message.id === "number" ? waiting.get(message.id) : undefined;
    waiting.delete(message.id ?? -1);
    entry?.resolve(message);
  });
  child.once("exit", (code, signal) => {
    state.exited = true;
    for (const entry of waiting.values())
      entry.reject(
        failWith({
          code: "RELKIT_DEV_CHECK_STOPPED",
          message: `The process that checks the project ${signal === null ? `exited with code ${code}` : `was stopped by ${signal}`}.`,
          ...(stderr === "" ? {} : { output: { source: "the check process", text: stderr } }),
        }),
      );
    waiting.clear();
  });
  return state;
}

/**
 * Kills the worker's process group and waits up to five seconds for it to exit.
 * @param worker - Running worker.
 */
async function stopWorker(worker: DevCheckerWorker): Promise<void> {
  const { child } = worker;
  if (child.pid === undefined || worker.exited) return;
  const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
  try {
    if (worker.grouped) process.kill(-child.pid, "SIGKILL");
    else child.kill("SIGKILL");
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ESRCH")) throw error;
  }
  // A cleared timer, so a worker that exits at once does not hold the process for the deadline.
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    exited,
    new Promise<void>((resolve) => (timer = setTimeout(resolve, 5_000))),
  ]);
  clearTimeout(timer);
  child.removeAllListeners();
  child.stderr?.removeAllListeners();
}

/**
 * Runtime flags of the check worker, which imports `relkit.config.ts` itself.
 * @returns Bun's flags, or the TypeScript hooks on Node.
 */
function workerFlags(): string[] {
  if (runtime.name === "bun") return ["--no-env-file", "--no-install"];
  return nodeTypeScriptFlags().slice(1);
}
