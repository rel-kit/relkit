/** Executes one serialized generation with initial-check reuse and typed diagnostics. */
import { Effect, Ref } from "effect";
import type { CandidateCompile, CandidateCompileRequest } from "../supervisor/index.js";
import { DEFAULT_TOOLING_CONFIG } from "../compiler/index.js";
import { cliTry } from "../cli-errors.js";
import { CliProject } from "../services/project.service.js";
import { formatDevDiagnostics } from "./dev-local-diagnostics.js";
import { telemetryConfigurationFromGraphEffect } from "./dev-telemetry-config.js";
import type { DevCompilerOptions } from "./dev-local.types.js";
import type { DevGenerationState } from "./dev-local-generation.types.js";

/**
 * Builds an accepted generation using the caller's captured project authority.
 * @param options - Session policy and telemetry configuration hook.
 * @param state - Session-owned refs/cache/resource scope; caller serializes access.
 * @param request - Candidate destination and generation identity.
 * @returns Lazy build receipt; check/build failures remain CliAdapterError.
 */
export const compileDevGenerationEffect = Effect.fn("Dev.compileGeneration")(function* (
  options: DevCompilerOptions,
  state: DevGenerationState,
  request: CandidateCompileRequest,
) {
  const project = yield* CliProject;
  const checked = yield* selectGenerationCheck(options, state, request);
  const configure = options.configureTelemetry;
  if (configure !== undefined)
    yield* telemetryConfigurationFromGraphEffect(checked.outputs.graph).pipe(
      Effect.flatMap((configuration) => configure(configuration)),
    );
  const inspection =
    options.configureInspector === undefined
      ? undefined
      : yield* options.configureInspector(
          (checked.config ?? DEFAULT_TOOLING_CONFIG).inspector,
          request,
        );
  const built = yield* project.build({
    projectRoot: options.projectRoot,
    mode: "development",
    buildDirectory: request.outputDirectory,
    check: async () => checked,
  });
  if (!built.ok)
    return yield* cliTry("dev.build.diagnostics", () => {
      throw new Error(formatDevDiagnostics(options.projectRoot, built.diagnostics, options.color));
    });
  // Later saves compare against this check to decide whether they can swap in place.
  yield* Ref.update(
    state.checks,
    (checks) => new Map([...[...checks].slice(-4), [request.token.generationToken, checked]]),
  );
  return generationReceipt(inspection);
});

/**
 * Selects one initial result or a fresh scoped compiler check and rejects diagnostics.
 * @param options - Session project and diagnostic color policy.
 * @param state - Single-use check and shutdown admission state.
 * @param request - Fresh generation identity when reuse is unavailable.
 * @returns Accepted validation evidence; typed transport/diagnostic failures remain visible.
 */
const selectGenerationCheck = Effect.fn("Dev.selectGenerationCheck")(function* (
  options: DevCompilerOptions,
  state: DevGenerationState,
  request: CandidateCompileRequest,
) {
  const project = yield* CliProject;
  if (yield* Ref.get(state.closing))
    return yield* cliTry("dev.compiler.closed", () => {
      throw new Error("Development compiler is closed.");
    });
  const initial = yield* Ref.getAndSet(state.initialCheck, undefined);
  const reused = initial === undefined ? undefined : yield* initial;
  const checked =
    reused ??
    (yield* project.checkDevelopment({
      projectRoot: options.projectRoot,
      generationId: `dev-${request.token.sourceToken}-${request.token.generationToken}`,
    }));
  if (!checked.ok)
    return yield* cliTry("dev.compiler.diagnostics", () => {
      throw new Error(
        formatDevDiagnostics(options.projectRoot, checked.diagnostics, options.color),
      );
    });
  return checked;
});

/**
 * Projects inspection evidence into the supervisor's build receipt.
 * @param inspection - Optional inspector credentials selected by this generation's policy.
 * @returns Backend entrypoint and only the environment selected by this generation.
 */
function generationReceipt(
  inspection: Readonly<Record<string, string | undefined>> | undefined,
): Awaited<ReturnType<CandidateCompile>> {
  // Bun runs the generated TypeScript entry directly.
  return {
    entrypoint: "server/index.ts",
    ...(inspection === undefined ? {} : { environment: { ...inspection } }),
  };
}
