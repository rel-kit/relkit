/**
 * Client of the warm development evaluator. Starts `evaluator-warm-child` on first use with
 * the request's allowlisted environment and the project root as working directory, sends
 * one request at a time over IPC and keeps the child for the next save. A child that
 * exceeds the evaluator deadline, exits, or is asked for a different root or environment
 * is stopped and replaced, as it is when a root `tsconfig*.json`, `jsconfig.json`, `package.json` or
 * `bunfig.toml` changes: Bun reads those once per process, so a new path alias would not resolve.
 * The timed-out request answers with the one-shot evaluator's
 * timeout failure, so check diagnostics stay the same. A runtime without an evictable module
 * registry (Node) cannot keep modules between saves, so there every evaluation is one-shot.
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { observeCompiler } from "../observability.js";
import { recordSequenceEndingNow } from "../../timings/timings.service.js";
import type { StageDuration } from "../../timings/timings.types.js";
import { outputTail, type OutputTail } from "./evaluator-output-tail.js";
import { failedResponseEffect } from "./evaluator-response.js";
import { allowlistedEnvironment, createEvaluatorRequestEffect } from "./evaluator-request.js";
import { evaluateCandidatesEffect } from "./evaluator.js";
import { runtime, scriptCommand } from "../../runtime/index.js";
import type { RuntimeSubprocess } from "relkit/runtime";
import type { EvaluatorOptions } from "./evaluator-request.types.js";
import type { EvaluatorModuleResult } from "./evaluator-protocol.types.js";
import type {
  WarmEvaluation,
  WarmEvaluator,
  WarmEvaluatorReply,
  WarmEvaluatorRequest,
} from "./evaluator-warm.types.js";
export type { WarmEvaluation, WarmEvaluator } from "./evaluator-warm.types.js";

/** A running warm child and what it was started for. */
interface WarmChild {
  readonly process: RuntimeSubprocess;
  readonly key: string;
  readonly pending: Map<number, (reply: WarmEvaluatorReply) => void>;
  readonly output: OutputTail;
}

/**
 * Creates a session-owned warm evaluator; no process starts until the first evaluation.
 * @returns Evaluation and close operations.
 */
export function createWarmEvaluator(): WarmEvaluator {
  if (runtime.modules.registry === undefined) return oneShotEvaluator();
  let child: WarmChild | undefined;
  let nextId = 0;
  const close = () => {
    child?.process.kill("SIGKILL");
    child = undefined;
  };
  const evaluate = Effect.fn("Discovery.evaluateWarmCandidates")(
    function* (
      options: EvaluatorOptions,
      invalidate: readonly string[],
      seed?: readonly EvaluatorModuleResult[],
    ) {
      const request = yield* createEvaluatorRequestEffect(options).pipe(Effect.orDie);
      const key = `${request.projectRoot}\0${request.environmentAllowlist.join(",")}\0${resolutionStamp(request.projectRoot)}`;
      const full = child === undefined || child.key !== key || child.process.exitCode !== null;
      if (full) {
        close();
        child = spawnWarmChild(request.projectRoot, request.environmentAllowlist, key);
      }
      const owner = child!;
      nextId += 1;
      // A seed only fills a new child; a running one already holds its modules.
      const message: WarmEvaluatorRequest = {
        id: nextId,
        request,
        invalidate,
        full,
        ...(full && seed !== undefined ? { seed } : {}),
      };
      const reply = yield* Effect.callback<WarmEvaluatorReply | undefined>((resume) => {
        owner.pending.set(message.id, (value) => resume(Effect.succeed(value)));
        owner.output.clear();
        owner.process.send(message);
        return Effect.sync(() => owner.pending.delete(message.id));
      }).pipe(Effect.timeoutOption(request.timeoutMs));
      const value = reply._tag === "None" ? undefined : reply.value;
      if (value === undefined || "error" in value) {
        close();
        const timedOut = reply._tag === "None";
        const failure = {
          code: timedOut ? "RELKIT_EVALUATOR_TIMEOUT" : "RELKIT_EVALUATOR_PROCESS_FAILED",
          message: failureMessage(timedOut, value, request.timeoutMs),
          generationId: request.generationId,
          ...(value?.exitCode === undefined ? {} : { exitCode: value.exitCode }),
        } as const;
        const response = yield* failedResponseEffect(
          request.generationId,
          request.sourceMaps,
          failure,
          owner.output.text(),
        );
        return { response, reimported: [] } satisfies WarmEvaluation;
      }
      yield* recordSequenceEndingNow(childSpans(value));

      return { response: value.response, reimported: value.reimported };
    },
    (effect, options) =>
      observeCompiler("discovery", "evaluateCandidates", effect, () => ({
        files: options.candidates.length,
      })),
  );
  return { evaluate, close };
}

/**
 * Turns the durations a warm child reported into `--timings` spans.
 * @param reply - Successful child reply.
 * @returns The child's start, when reported, then its evaluation, in the order they ran.
 */
function childSpans(reply: {
  readonly durationMs?: number;
  readonly loadMs?: number;
  readonly reimported: readonly string[];
}): readonly StageDuration[] {
  if (reply.durationMs === undefined) return [];

  const evaluation = {
    name: "evaluator.child",
    duration: reply.durationMs,
    detail: `${reply.reimported.length} files imported`,
  };
  return reply.loadMs === undefined
    ? [evaluation]
    : [{ name: "evaluator.load", duration: reply.loadMs }, evaluation];
}

/** The root files a Bun process reads once to resolve imports. */
const RESOLUTION_FILE = /^(tsconfig.*\.json|jsconfig\.json|package\.json|bunfig\.toml)$/;

/**
 * Stamps the project's resolution files, so a changed alias or package entry starts a new child.
 * @param projectRoot - Project root.
 * @returns Each file's name, modification time and size.
 */
function resolutionStamp(projectRoot: string): string {
  try {
    return readdirSync(projectRoot)
      .filter((name) => RESOLUTION_FILE.test(name))
      .sort()
      .map((name) => {
        const stats = statSync(join(projectRoot, name));
        return `${name}:${stats.mtimeMs}:${stats.size}`;
      })
      .join("|");
  } catch {
    return "";
  }
}

/**
 * Evaluates every request in a fresh one-shot child, reporting every candidate as re-imported.
 * @returns An evaluator with nothing to close.
 */
function oneShotEvaluator(): WarmEvaluator {
  return {
    evaluate: (options) =>
      evaluateCandidatesEffect(options).pipe(
        Effect.map((response) => ({
          response,
          reimported: options.candidates.map((candidate) =>
            relative(
              options.projectRoot,
              resolve(
                options.projectRoot,
                typeof candidate === "string" ? candidate : candidate.fileName,
              ),
            ).replaceAll("\\", "/"),
          ),
        })),
      ),
    close: () => undefined,
  };
}

/**
 * Describes why a warm evaluation produced no response.
 * @param timedOut - Whether the deadline elapsed.
 * @param reply - Error reply, if the child answered or exited.
 * @param timeoutMs - Evaluator deadline.
 * @returns Diagnostic message matching the one-shot evaluator's wording.
 */
function failureMessage(
  timedOut: boolean,
  reply: { readonly error: string } | undefined,
  timeoutMs: number,
): string {
  if (timedOut) return `Evaluator exceeded ${timeoutMs}ms and was killed.`;
  return reply?.error ?? "The evaluator exited.";
}

/**
 * Starts the warm child with the allowlisted environment.
 * @param projectRoot - Evaluator working directory.
 * @param allowlist - Environment names the child may read.
 * @param key - Identity of this configuration.
 * @returns The running child.
 */
function spawnWarmChild(projectRoot: string, allowlist: readonly string[], key: string): WarmChild {
  const pending = new Map<number, (reply: WarmEvaluatorReply) => void>();
  const process = runtime.processes.spawn(
    scriptCommand(childPath(), { bunFlags: ["--no-install"] }),
    {
      cwd: projectRoot,
      env: allowlistedEnvironment(allowlist),
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      ipc: (message) => {
        const reply = message as WarmEvaluatorReply;
        pending.get(reply.id)?.(reply);
        pending.delete(reply.id);
      },
    },
  );
  const output = outputTail([process.stdout, process.stderr]);
  // A crashed child settles every waiter instead of leaving it to the deadline.
  void process.exited.then(async (exitCode) => {
    await output.drained();
    for (const resolve of pending.values())
      resolve({ id: -1, error: `The evaluator exited with code ${exitCode}.`, exitCode });
    pending.clear();
  });
  return { process, key, pending, output };
}

/**
 * Chooses the built warm-child entry or its source fallback.
 * @returns Absolute entry path.
 */
function childPath(): string {
  const compiled = fileURLToPath(new URL("./evaluator-warm-child.js", import.meta.url));
  return existsSync(compiled)
    ? compiled
    : fileURLToPath(new URL("./evaluator-warm-child.ts", import.meta.url));
}
