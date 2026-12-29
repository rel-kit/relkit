import { access, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Context, Layer } from "effect";
import { cleanupCandidate, resolvePort, terminate } from "./candidate-process.js";
import { captureOutput } from "./candidate-output.js";
import { dispatchCandidateMessage, type CandidateMessage } from "./candidate-ipc.js";
import type { RuntimeSubprocess } from "relkit/runtime";
import { runtime, scriptCommand } from "../runtime/index.js";
import { recordServerPrewarm, takeServerPrewarm } from "./candidate-prewarm.js";
import type { CandidatePlatformService } from "./candidate-service.types.js";

/** Runs the entry of a generation and reports the error that stops it, compiled or source. */
const SERVER_CHILD = fileURLToPath(
  new URL(`./server-child.${import.meta.url.endsWith(".ts") ? "ts" : "js"}`, import.meta.url),
);

/** Acquired native boundary, with identical live/test platform contracts. */
export class CandidatePlatform extends Context.Service<
  CandidatePlatform,
  CandidatePlatformService
>()("relkit/supervisor/CandidatePlatform") {}

/** Filesystem/process adapters only; acquisition never starts a process or compilation. */
export const CandidatePlatformLive = Layer.succeed(
  CandidatePlatform,
  CandidatePlatform.of({
    directory: async (context) => {
      await mkdir(context.directoryRoot, { recursive: true });
      await mkdir(context.directory);
    },
    access,
    cleanup: cleanupCandidate,
    port: resolvePort,
    spawn: (entrypoint, options, environment) => {
      recordServerPrewarm(options.projectRoot, entrypoint);
      // The first candidate takes the process `relkit dev` started early, when there is one.
      const warm = takeServerPrewarm({
        projectRoot: options.projectRoot,
        entry: entrypoint,
        env: environment,
        receive: (owner, message) => dispatchCandidateMessage(owner, message as CandidateMessage),
      });
      if (warm !== undefined) {
        // An abort listener added after the abort never runs, so an aborted start stops it now.
        if (options.signal?.aborted === true) warm.kill("SIGKILL");
        else options.signal?.addEventListener("abort", () => warm.kill("SIGKILL"), { once: true });
        return warm;
      }
      const child: RuntimeSubprocess = runtime.processes.spawn(
        [...scriptCommand(SERVER_CHILD), entrypoint],
        {
          cwd: options.projectRoot,
          env: environment,
          stdin: "ignore",
          stdout: "pipe",
          stderr: "pipe",
          // The dev reload path swaps a running candidate's handler table over this channel.
          ipc: (message) => dispatchCandidateMessage(child, message as CandidateMessage),
          ...(options.signal === undefined ? {} : { signal: options.signal }),
        },
      );
      return child;
    },
    stop: terminate,
    output: (child, options, directory, limit, signal) =>
      captureOutput(child, options.logger, options.token, directory, limit, signal),
  }),
);
