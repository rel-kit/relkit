/**
 * Runs a worker that loads the application in a process of its own, and reads the one result file
 * it writes. What the application prints there is kept for a failure, and never stops the worker.
 */
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect, Option, Schema } from "effect";
import { redactText, type FailureInput } from "relkit/diagnostics/failure";
import { cliTry, isMissingFile } from "../cli-errors.js";
import { failWith } from "../cli-failure.js";
import { nodeTypeScriptFlags, runtime } from "../runtime/index.js";
import { oneShotEnvironment } from "../runtime/one-shot-environment.js";
import { cleanupEffect } from "../services/cleanup.service.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { CliProcess } from "../services/process.service.js";

/** The end of the application's output that is kept, for each of its two streams. */
const KEPT_OUTPUT_BYTES = 64 * 1024;

/** One run of a worker. */
export interface WorkerRequest {
  /** Its module beside this one's folder, without the extension: `database/migrate-worker`. */
  readonly module: string;
  readonly cwd: string;
  readonly args: readonly string[];
  /** The failure of a worker that ended without a result. */
  readonly unfinished: Pick<FailureInput, "code" | "outcome" | "fix">;
}

/**
 * Runs a worker once.
 * @typeParam Response - The worker's result.
 * @param request - The worker and its arguments.
 * @param response - The schema of its result.
 * @returns The decoded result; a worker that wrote none fails with what it printed.
 */
export const runWorker = Effect.fn("Cli.worker")(function* <Response>(
  request: WorkerRequest,
  response: Schema.Codec<Response>,
) {
  const files = yield* CliFileSystem;
  const processes = yield* CliProcess;
  // The worker accepts only a result file in a directory of this prefix.
  const temporary = yield* Effect.acquireRelease(
    files.stage(join(tmpdir(), "relkit-db-migrate-")),
    (path) => cleanupEffect("worker.result.remove", files.remove(path)),
  );
  const resultPath = join(temporary, "result.json");
  // Node loads no dotenv file; the worker sees the application's files under the process
  // environment. Under Bun this is the process environment unchanged.
  const environment = yield* oneShotEnvironment(request.cwd);
  // The worker loads the application's TypeScript, so on Node it runs with the TypeScript hooks.
  const [command = process.execPath, ...flags] =
    runtime.name === "bun" ? [process.execPath] : nodeTypeScriptFlags();
  const child = yield* processes.run({
    command,
    args: [...flags, modulePath(request.module), resultPath, ...request.args],
    cwd: request.cwd,
    environment,
    maximumOutputBytes: KEPT_OUTPUT_BYTES,
    overflow: "keep-end",
  });
  const text = yield* files.readText(resultPath).pipe(
    Effect.asSome,
    Effect.catchIf(isMissingFile, () => Effect.succeedNone),
  );
  const result = yield* cliTry("worker.result", () => parsed(Option.getOrElse(text, () => "")));
  if (result === undefined) {
    return yield* Effect.fail(unfinished(request, child));
  }

  return yield* Schema.decodeUnknownEffect(response)(result);
}, Effect.scoped);

function modulePath(module: string): string {
  const extension = import.meta.url.endsWith(".ts") ? "ts" : "js";

  return fileURLToPath(new URL(`../${module}.${extension}`, import.meta.url));
}

/** The worker creates the file before it runs, so one that was stopped leaves it empty. */
function parsed(text: string): unknown {
  return text === "" ? undefined : JSON.parse(text);
}

function unfinished(
  { unfinished: input }: WorkerRequest,
  child: { readonly exitCode: number; readonly stdout: string; readonly stderr: string },
) {
  const text = redactText(`${child.stdout}${child.stderr}`.trim());

  return failWith({
    ...input,
    message: `The application ended the command with status ${child.exitCode} before it finished.`,
    ...(text === "" ? {} : { output: { source: "your application", text } }),
  });
}
