import { observeCompiler } from "../observability.js";
import { normalizeSourcePathEffect } from "relkit/contracts";
import { realpathSync } from "node:fs";
import { installProjectHandlers } from "../../edge-failure.js";
import { isAbsolute, relative, resolve } from "node:path";
import { Effect, Result } from "effect";
import { echoOutput } from "./evaluator-output-echo.js";
import { acquireEvaluatorDetectors } from "./evaluator-detectors.js";
import { acquireDiagnosticsReporter } from "./evaluator-diagnostics-reporter.js";
import { sideEffectFailureEffect, snapshotModuleEffect } from "./evaluator-child-utils.js";
import { EvaluatorChildBoundaryError } from "./evaluator-child-errors.js";
import { discardFailedModules } from "./evaluator-failed-modules.js";
import {
  candidateUrl,
  evaluatorResponse,
  failureResponse,
  importFailure,
  isMainModule,
  readEvaluatorRequest,
} from "./evaluator-child-framing.js";
import { encodeEvaluatorFrame } from "./evaluator-protocol.js";
import { CandidateResultSchema, EvaluatorFailure } from "./evaluator-protocol-schema.js";
import type {
  EvaluatorCandidate,
  EvaluatorFailure as Failure,
  EvaluatorModuleResult as Module,
  EvaluatorRequest,
} from "./evaluator-protocol.types.js";
export { CandidateResultSchema } from "./evaluator-protocol-schema.js";
export type { CandidateResult } from "./evaluator-child.types.js";

/**
 * Reads and validates the native child request before importing candidate modules.
 * @returns A lazy effect yielding a response, with expected request/root failures framed.
 * @remarks Native adapters classify expected failures; defects and interruption remain visible.
 */
const evaluateFromStdin = Effect.fn("Discovery.evaluateFromStdin")(function* () {
  const decoded = yield* readEvaluatorRequest().pipe(Effect.result);
  if (Result.isFailure(decoded)) {
    return yield* failureResponse(
      "unknown",
      false,
      EvaluatorFailure.make({
        code: "RELKIT_EVALUATOR_REQUEST_INVALID",
        message: decoded.failure.message,
        generationId: "unknown",
      }),
    );
  }
  const request = decoded.success;
  const root = yield* validateRoot(request).pipe(Effect.result);
  if (Result.isFailure(root)) {
    return yield* failureResponse(
      request.generationId,
      request.sourceMaps,
      EvaluatorFailure.make({
        code: "RELKIT_EVALUATOR_ROOT_INVALID",
        message: "Evaluator working directory does not match the requested project root.",
        generationId: request.generationId,
      }),
    );
  }
  return yield* evaluateCandidates(request);
});

/**
 * Confirms the process and request identify the same real project root.
 * @param request - Decoded evaluator request.
 * @returns A lazy effect that succeeds only when roots match, with typed native/root failures.
 */
const validateRoot = Effect.fn("Discovery.validateEvaluatorChildRoot")(function* (
  request: EvaluatorRequest,
) {
  const roots = yield* Effect.try({
    try: () => [realpathSync(resolve(process.cwd())), realpathSync(resolve(request.projectRoot))],
    catch: (cause) => new EvaluatorChildBoundaryError({ operation: "resolve-root", cause }),
  });
  if (roots[0] !== roots[1])
    return yield* Effect.fail(
      new EvaluatorChildBoundaryError({
        operation: "validate-root",
        cause: new Error("Evaluator root mismatch."),
      }),
    );
});

/**
 * Evaluates candidates sequentially because native hooks belong to the entire child process.
 * @param request - Decoded evaluator configuration and ordered candidates.
 * @returns A lazy effect yielding ordered results and captured output.
 * @remarks No retries occur: module evaluation is not idempotent, and import cannot be cancelled.
 */
export const evaluateCandidates = Effect.fn("Discovery.evaluateCandidates")(
  function* (request: EvaluatorRequest) {
    const succeeded: string[] = [];
    const results = yield* Effect.forEach(request.candidates, (candidate) =>
      evaluateCandidate(candidate, request, succeeded),
    );
    const modules: Module[] = [];
    const failures: Failure[] = [];
    let stdout = "";
    let stderr = "";
    for (const result of results) {
      stdout += result.stdout;
      stderr += result.stderr;
      if (result.failure !== undefined) failures.push(result.failure);
      else if (result.module !== undefined) modules.push(result.module);
    }
    const warnings = results.flatMap((result) => result.warnings ?? []);
    return yield* evaluatorResponse(request, modules, failures, stdout, stderr, warnings);
  },
  (effect, request) =>
    observeCompiler(
      "discovery",
      "evaluateCandidates",
      effect,
      () => ({ files: request.candidates.length }),
      false,
    ),
);

/**
 * Imports one candidate under scoped native hooks and snapshots accepted descriptors.
 * @param candidate - Source candidate within the requested project root.
 * @param request - Accepted evaluator configuration and generation.
 * @param succeeded - Files imported so far in a one-shot evaluation, extended on success.
 * @returns A lazy effect yielding success or an expected framed candidate failure.
 * @remarks Escaped paths fail before acquiring hooks. Import rejections are expected native
 * boundary failures; snapshot defects, acquisition defects and interruption remain visible.
 */
export const evaluateCandidate = Effect.fn("Discovery.evaluateCandidate")(
  function* (candidate: EvaluatorCandidate, request: EvaluatorRequest, succeeded?: string[]) {
    const normalized = yield* normalizeCandidate(candidate.file, request.projectRoot).pipe(
      Effect.result,
    );
    if (Result.isFailure(normalized)) {
      return CandidateResultSchema.make({
        module: undefined,
        failure: yield* importFailure(normalized.failure.cause, candidate.file, request),
        stdout: "",
        stderr: "",
      });
    }
    return yield* Effect.scoped(
      Effect.gen(function* () {
        const { projectRoot, networkAllowlist } = request;
        const generatedDirectory = resolve(projectRoot, request.generatedDirectory);
        const roots = { projectRoot, generatedDirectory, networkAllowlist };
        const detector = yield* acquireEvaluatorDetectors(roots, echoOutput);
        const reported = yield* acquireDiagnosticsReporter(candidate.file);
        const imported = yield* importCandidate(normalized.success, request.generationId).pipe(
          Effect.result,
        );
        const report = yield* detector.finishEffect();
        const warnings = reported.length === 0 ? {} : { warnings: Object.freeze([...reported]) };
        const output = { stdout: report.stdout, stderr: report.stderr, ...warnings };
        if (report.sideEffects.length > 0) {
          return CandidateResultSchema.make({
            module: undefined,
            failure: yield* sideEffectFailureEffect(report.sideEffects, candidate.file, request),
            ...output,
          });
        }
        if (Result.isFailure(imported)) {
          // Bun keeps a failed module in its loader; a later import of it would hang or load half.
          discardFailedModules(
            imported.failure.cause,
            normalized.success,
            request.projectRoot,
            succeeded,
          );
          return CandidateResultSchema.make({
            module: undefined,
            failure: yield* importFailure(imported.failure.cause, candidate.file, request),
            ...output,
          });
        }
        // An import that cannot be made fails its module as a throw from the module would.
        const snapshot = yield* snapshotModuleEffect(imported.success, candidate, request).pipe(
          Effect.result,
        );
        if (Result.isSuccess(snapshot)) {
          succeeded?.push(normalized.success);
          return CandidateResultSchema.make({
            module: snapshot.success,
            failure: undefined,
            ...output,
          });
        }
        const failure = yield* importFailure(snapshot.failure.cause, candidate.file, request);
        return CandidateResultSchema.make({ module: undefined, failure, ...output });
      }),
    );
  },
  (effect) =>
    observeCompiler("discovery", "evaluateCandidate", effect, () => ({ files: 1 }), false),
);

/**
 * Resolves a candidate through the existing typed portable-path contract.
 * @param file - Candidate path to normalize.
 * @param projectRoot - Absolute root owning all candidates.
 * @returns A lazy effect yielding an absolute in-root path or a typed boundary failure.
 */
const normalizeCandidate = Effect.fn("Discovery.normalizeEvaluatorCandidate")(function* (
  file: string,
  projectRoot: string,
) {
  const normalized = yield* normalizeSourcePathEffect(file, projectRoot).pipe(
    Effect.mapError(
      (cause) => new EvaluatorChildBoundaryError({ operation: "normalize-candidate", cause }),
    ),
  );
  const absolute = resolve(projectRoot, normalized);
  const outside = relative(projectRoot, absolute);
  if (outside === ".." || outside.startsWith("../") || isAbsolute(outside)) {
    return yield* Effect.fail(
      new EvaluatorChildBoundaryError({
        operation: "normalize-candidate",
        cause: new Error("Candidate file must remain inside the project root."),
      }),
    );
  }
  return absolute;
});

/**
 * Adapts the native module loader's unknown rejection channel.
 * @param file - Absolute normalized candidate path.
 * @param generationId - Cache-busting generation identity supplied by the request.
 * @returns A lazy effect yielding the native namespace or a typed loader rejection.
 * @remarks Native imports cannot abort; parent deadlines terminate the child. Interruption remains interruption.
 */
const importCandidate = Effect.fn("Discovery.importEvaluatorCandidate")(function* (
  file: string,
  generationId: string,
) {
  return yield* Effect.tryPromise({
    try: () => import(candidateUrl(file, generationId)) as Promise<Record<string, unknown>>,
    catch: (cause) => new EvaluatorChildBoundaryError({ operation: "import-candidate", cause }),
  });
});
if (import.meta.main ?? isMainModule(import.meta.url)) {
  // This process entrypoint is the sole asynchronous runtime/transport boundary.
  installProjectHandlers();
  const response = await Effect.runPromise(evaluateFromStdin());
  process.stdout.write(encodeEvaluatorFrame(response));
  process.exitCode = response.status === "ok" ? 0 : 1;
}
