/**
 * Entry of the warm evaluator: one long-lived child per `relkit dev` session that keeps the
 * modules it evaluated. Each IPC request carries an ordinary evaluator request and the
 * files the caller knows changed (the changed sources and their descriptor dependents from
 * the compiler's watch dependency index). The child adds every loaded module whose file
 * changed on disk, evicts those modules and their importers from the runtime's module registry, imports
 * only the evicted candidates again under the request's generation URL, and reuses the
 * snapshot of every other candidate. Detectors wrap each import exactly as in the one-shot
 * child, and the child runs with the same allowlisted environment.
 */
import { relative, resolve } from "node:path";
import { Effect } from "effect";
import { createModuleReloader } from "relkit/host";
import { currentRuntime } from "relkit/runtime";
import { installProjectHandlers } from "../../edge-failure.js";
import { evaluatorResponse } from "./evaluator-child-framing.js";
import { evaluateCandidate } from "./evaluator-child.js";
import { decodeEvaluatorRequest } from "./evaluator-protocol.js";
import type { CandidateResult } from "./evaluator-child.types.js";
import type { EvaluatorFailure, EvaluatorModuleResult } from "./evaluator-protocol.types.js";
import type { WarmEvaluatorReply, WarmEvaluatorRequest } from "./evaluator-warm.types.js";

installProjectHandlers();
const reloader = createModuleReloader(process.cwd(), (await currentRuntime()).modules);
const results = new Map<string, CandidateResult>();

/**
 * Evaluates one request, re-importing only what changed.
 * @param message - Accepted IPC request.
 * @returns The reply with the response and the candidates imported again.
 */
const evaluate = Effect.fn("Discovery.evaluateWarm")(function* (message: WarmEvaluatorRequest) {
  const request = yield* decodeEvaluatorRequest(message.request);
  const root = resolve(request.projectRoot);
  if (message.full) results.clear();
  // Snapshots from a cached check stand for modules this child has not imported.
  for (const module of message.seed ?? [])
    results.set(resolve(root, module.file), {
      module,
      failure: undefined,
      stdout: "",
      stderr: "",
    });
  // Stamps from before evaluation: a save landing while candidates load is reported next time.
  const before = reloader.stamps();
  const changed = [...reloader.changed(), ...message.invalidate.map((file) => resolve(root, file))];
  const evicted = new Set(reloader.invalidate(changed));
  const reimported: string[] = [];
  const outcomes: CandidateResult[] = [];
  for (const candidate of request.candidates) {
    const file = resolve(root, candidate.file);
    const cached = results.get(file);
    if (cached !== undefined && !evicted.has(file) && cached.failure === undefined) {
      outcomes.push(withGeneration(cached, request.generationId));
      continue;
    }
    const result = yield* evaluateCandidate(candidate, request);
    // A failed import leaves what it reached unloadable; drop it so later candidates fail too. The
    // snapshots go with the modules: a dropped prompt without an `id` gets a new process-local one
    // when it loads again, and an agent evaluated before the failure still holds the old one.
    if (result.failure !== undefined)
      for (const dropped of reloader.discardFailed()) results.delete(dropped);
    results.set(file, result);
    reimported.push(relative(root, file).replaceAll("\\", "/"));
    outcomes.push(result);
  }
  reloader.record(before);
  const modules: EvaluatorModuleResult[] = [];
  const failures: EvaluatorFailure[] = [];
  for (const outcome of outcomes) {
    if (outcome.failure !== undefined) failures.push(outcome.failure);
    else if (outcome.module !== undefined) modules.push(outcome.module);
  }
  const warnings = outcomes.flatMap((outcome) => outcome.warnings ?? []);
  const response = yield* evaluatorResponse(request, modules, failures, "", "", warnings);

  return { id: message.id, response, reimported } satisfies WarmEvaluatorReply;
});

/**
 * Re-labels a reused snapshot with the current generation, which its references carry.
 * @param result - Snapshot from an earlier generation.
 * @param generationId - Current generation identity.
 * @returns The same snapshot addressed to the current generation.
 */
function withGeneration(result: CandidateResult, generationId: string): CandidateResult {
  if (result.module === undefined) return result;
  return {
    ...result,
    stdout: "",
    stderr: "",
    module: {
      ...result.module,
      manifestReferences: result.module.manifestReferences.map((reference) => ({
        ...reference,
        generationId,
      })),
    },
  };
}

let first = true;
process.on("message", (message: WarmEvaluatorRequest) => {
  // Durations for `--timings`: this child's own clock starts at its process start.
  const received = performance.now();
  const loadMs = first ? { loadMs: received } : {};
  first = false;
  void Effect.runPromise(evaluate(message)).then(
    (reply) => process.send?.({ ...reply, ...loadMs, durationMs: performance.now() - received }),
    (error) =>
      process.send?.({ id: message.id, error: String(error) } satisfies WarmEvaluatorReply),
  );
});
// The parent owns this child; losing the channel means the session is gone.
process.on("disconnect", () => process.exit(0));
