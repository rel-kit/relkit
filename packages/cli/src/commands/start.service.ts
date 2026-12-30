import { join, resolve } from "node:path";
import { Context, Effect, Layer } from "effect";
import { serverStopTimeout } from "relkit/engine/server-runtime";
import { DEFAULT_CANDIDATE_HEALTH_TIMEOUT_MS } from "../supervisor/index.js";
import { cliTry, type CliFailureError } from "../cli-errors.js";
import { failWith } from "../cli-failure.js";
import { observeCli } from "../cli-runtime.js";
import { CliFileSystem, fileSystemLayer } from "../services/filesystem.service.js";
import { oneShotEnvironment } from "../runtime/one-shot-environment.js";
import { cleanupLayer } from "../services/cleanup.service.js";
import { CliPortProbe, isPortTaken, portProbeLayer } from "./port-availability.service.js";
import { resolveApplicationPort } from "./ports.js";
import { CliBuiltProject, builtProjectLive } from "./start-built.js";
import { CliStartNative, startNativeLive } from "./start-native.service.js";
import { CliStartProcess, startProcessLive } from "./start-process.service.js";
import { waitForStartHealthEffect } from "./start-health.js";
import { builtServerCommand } from "../runtime/index.js";
import type { StartOperations, StartOptions } from "./start.types.js";

/** Where a built server listens when `RELKIT_HOSTNAME` names no address. */
const ALL_INTERFACES = "0.0.0.0";

/** Production process domain whose returned resources belong to the caller's Scope. */
export class CliStart extends Context.Service<CliStart, StartOperations>()("relkit/cli/Start") {}

/**
 * Captures built-artifact, native bind/fetch, and process capabilities.
 * @returns A start Layer retaining explicit infrastructure requirements.
 */
export const startLive = makeStartLive({});

/**
 * Captures per-invocation settings without acquiring a process or listener.
 * @param defaults - Caller policy and production bind defaults.
 * @returns A start Layer with native requirements preserved.
 */
function makeStartLive(defaults: StartOptions) {
  return Layer.effect(
    CliStart,
    Effect.gen(function* () {
      const built = yield* CliBuiltProject;
      const native = yield* CliStartNative;
      const processes = yield* CliStartProcess;
      const files = yield* CliFileSystem;
      const ports = yield* CliPortProbe;
      return CliStart.of({
        start: Effect.fn("Start.start")(
          function* (overrides) {
            const options = { ...defaults, ...overrides };
            const projectRoot = resolve(options.projectRoot ?? process.cwd());
            const buildDirectory = resolve(
              options.buildDirectory ?? join(projectRoot, ".relkit", "build"),
            );
            const artifacts = yield* built.read(buildDirectory);
            const hostname = options.hostname ?? "127.0.0.1";
            const healthTimeoutMs = options.healthTimeoutMs ?? DEFAULT_CANDIDATE_HEALTH_TIMEOUT_MS;
            yield* cliTry("start.settings", () => {
              if (!Number.isSafeInteger(healthTimeoutMs) || healthTimeoutMs < 1) {
                throw invalidOption("healthTimeoutMs", healthTimeoutMs, 1);
              }

              const { stopTimeoutMs } = options;
              if (
                stopTimeoutMs !== undefined &&
                (!Number.isSafeInteger(stopTimeoutMs) || stopTimeoutMs < 0)
              ) {
                throw invalidOption("stopTimeoutMs", stopTimeoutMs, 0);
              }

              if (options.signal?.aborted)
                throw options.signal.reason ?? new Error("Start was aborted.");
            });
            // A built server on Node reads no environment file itself; the files fill what the
            // process environment lacks, as Bun's loader does.
            const inherited = yield* oneShotEnvironment(projectRoot).pipe(
              Effect.provideService(CliFileSystem, files),
            );
            const source = {
              ...Object.fromEntries(
                Object.entries(inherited).filter(
                  (entry): entry is [string, string] => entry[1] !== undefined,
                ),
              ),
              ...Object.fromEntries(
                Object.entries(options.environment ?? {}).filter(
                  (entry): entry is [string, string] => entry[1] !== undefined,
                ),
              ),
            };
            const requested = yield* cliTry("start.port.settings", () =>
              resolveApplicationPort({
                ...(options.port === undefined ? {} : { flag: options.port }),
                source,
                ...(artifacts.manifest.server?.port === undefined
                  ? {}
                  : { configured: artifacts.manifest.server.port }),
              }),
            );
            const port = yield* native.allocate(requested, hostname);
            const bound = source.RELKIT_HOSTNAME || ALL_INTERFACES;
            yield* ports.check(port, bound, "--port");
            // A port that is taken on the address of the health checks alone lets the server start,
            // and another program then answers for it. No other reason concerns the server.
            if (hostname !== bound) {
              yield* ports.check(port, hostname, "--port").pipe(
                Effect.catchIf(
                  (error) => !isPortTaken(error),
                  () => Effect.void,
                ),
              );
            }

            const owned = yield* processes.spawn({
              command: builtServerCommand(
                artifacts.manifest.runtime === "node" ? "node" : "bun",
                join(buildDirectory, artifacts.manifest.entrypoint),
              ),
              cwd: projectRoot,
              environment: {
                ...source,
                // A started build is production unless the operator chose the RelKit environment.
                RELKIT_ENV: source.RELKIT_ENV ?? "production",
                PORT: String(port),
                RELKIT_GRAPH_HASH: artifacts.graphHash,
              },
              stopTimeoutMs: options.stopTimeoutMs ?? serverStopTimeout(source),
              ...(options.output === undefined ? {} : { output: options.output }),
            });
            yield* waitForStartHealthEffect(hostname, port, healthTimeoutMs, owned).pipe(
              Effect.provideService(CliStartNative, native),
            );
            return Object.freeze({
              projectRoot,
              buildDirectory,
              hostname,
              port,
              process: owned.child,
              exited: owned.child.exited,
              settledOutput: owned.settledOutput,
              stopEffect: owned.stop,
            });
          },
          (effect) => observeCli("start.start", effect),
        ),
      });
    }),
  );
}

/**
 * Provides the native production dependency graph without opening the process lifetime.
 * @param options - Native adapter replacements and invocation defaults.
 * @returns A start Layer; each start still requires the caller's explicit Scope.
 * @example
 * ```ts
 * import { Effect } from "effect";
 * await Effect.runPromise(runStartEffect({ port: 0 }).pipe(Effect.provide(startLiveLayer())));
 * ```
 */
export function startLiveLayer(options: StartOptions = {}): Layer.Layer<CliStart> {
  const processes = startProcessLive(options.spawn).pipe(Layer.provide(cleanupLayer));
  return makeStartLive(options).pipe(
    Layer.provide(
      Layer.mergeAll(
        builtProjectLive.pipe(Layer.provide(fileSystemLayer)),
        fileSystemLayer,
        startNativeLive(options.fetch).pipe(Layer.provide(cleanupLayer)),
        processes,
        portProbeLayer,
      ),
    ),
  );
}

function invalidOption(name: string, found: number, minimum: number): CliFailureError {
  return failWith({
    code: "RELKIT_START_OPTION_INVALID",
    message: `${name} must be a whole number of milliseconds, ${minimum} or more.`,
    found: String(found),
  });
}
