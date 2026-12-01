/**
 * Normalizes a successful descriptor evaluation, checks graph-selected native
 * services and publishes one diagnostic/artifact cohort. Registry writes retain
 * their existing ordering; typed adapter failures remain owned by checkProject.
 */
import { canonicalJson } from "relkit/contracts";
import {
  checkConventions,
  extractDescriptors,
  normalizeCompilation,
  resolvedIdentities,
  type GeneratedOutputs,
} from "../compiler/index.js";
import { sortDiagnostics } from "relkit/diagnostics";
import { Effect } from "effect";
import { cliTry } from "../cli-errors.js";
import { CliCompiler } from "../services/compiler.service.js";
import {
  checkSelectedRequirements,
  agentAdapterPackages,
  sourceIntegrationCandidates,
  sourceIntegrationImports,
} from "./check-dependencies.js";
import { checkSelectedServiceRequirements } from "./check-service-dependencies.js";
import { writeContextRegistryEffect } from "./check-context-registry.js";
import { writeEventRegistryEffect } from "./check-event-registry.js";
import { packageApplicationIdEffect } from "./check-input.js";
import { emitCheckResultEffect } from "./check-result.js";
import { conventionDescriptor, evaluatorWarningDiagnostics } from "./check-support.js";
import { vercelRealtimeDiagnosticsEffect } from "./check-vercel-realtime.js";
import { workersProviderDiagnosticsEffect } from "./check-workers-providers.js";
import { deprecatedTaskOptionDiagnostics, taskOptionDiagnostics } from "./task-option-warnings.js";
import type { evaluateCheckSources } from "./check-evaluation.js";
import type { CheckOptions } from "./check.types.js";

/**
 * Produces normalized graph outputs after declaration registries and typechecks.
 * @param projectRoot - Application and package resolution root.
 * @param input - The same evaluated generation and source facts.
 * @param options - Compilation mode selected by the caller.
 * @returns Normalized outputs, descriptor provenance and type diagnostics.
 */
const normalizeCheckEvaluation = Effect.fn("Project.checkNormalization")(function* (
  projectRoot: string,
  input: Effect.Success<ReturnType<typeof evaluateCheckSources>>,
  options: CheckOptions,
) {
  const compiler = yield* CliCompiler;
  const { evaluator, config, discoverySources, declaredIntegrations } = input;
  const extracted = yield* cliTry("project.extract", () =>
    extractDescriptors(evaluator, { projectRoot, sources: discoverySources }),
  );
  const declaredPackages = new Set(declaredIntegrations.map((entry) => entry.packageName));
  const missingAdapters = agentAdapterPackages(extracted.map((entry) => entry.descriptor)).filter(
    (name) => !declaredPackages.has(name),
  );
  const runtimeIntegrationPackages =
    missingAdapters.length > 0
      ? yield* cliTry("project.dependencyImports", () =>
          sourceIntegrationImports(
            projectRoot,
            sourceIntegrationCandidates(
              projectRoot,
              discoverySources,
              options.configPath,
              config.exclude,
            ),
            options.configPath,
            missingAdapters,
          ),
        ).pipe(Effect.flatMap((options) => compiler.integrationPackages(options)))
      : declaredIntegrations;
  const appId = yield* packageApplicationIdEffect(projectRoot);
  const normalization = yield* cliTry("project.normalize", () =>
    normalizeCompilation({
      evaluator,
      // The descriptors were just extracted from this evaluation; normalization reuses them.
      extracted,
      projectRoot,
      sources: discoverySources,
      appId,
      mode: options.mode ?? "development",
      runtimeIntegrationPackages,
    }),
  );
  // The registries name inferred IDs, so they are written after normalization resolves them.
  const identities = resolvedIdentities(normalization.descriptors);
  yield* Effect.all(
    [
      writeEventRegistryEffect(extracted, projectRoot, config.generatedDirectory),
      writeContextRegistryEffect(extracted, projectRoot, config.generatedDirectory, identities),
    ],
    { concurrency: 2 },
  );
  options.onWatchIndex?.(normalization.watch);
  const typeDiagnostics =
    options.typecheck === false
      ? []
      : yield* compiler.typecheck(projectRoot, config.generatedDirectory, config.check);
  return { normalization, extracted, typeDiagnostics };
});

/**
 * Validates selected graph requirements before publishing the generated cohort.
 * @param projectRoot - Application root retained in diagnostic source paths.
 * @param input - Successful generation inputs and output directory.
 * @param options - Existing compilation policy.
 * @returns Content-aware generated artifact results and sorted diagnostics.
 */
export const finishCheckEvaluation = Effect.fn("Project.finishCheck")(function* (
  projectRoot: string,
  input: Effect.Success<ReturnType<typeof evaluateCheckSources>>,
  options: CheckOptions,
) {
  const { normalization, extracted, typeDiagnostics } = yield* normalizeCheckEvaluation(
    projectRoot,
    input,
    options,
  );
  const untested = yield* checkSelectedRequirements(
    projectRoot,
    normalization.outputs.runtimeIntegrations,
  );
  const diagnostics = sortDiagnostics([
    ...typeDiagnostics,
    ...untested,
    ...normalization.diagnostics,
    ...evaluatorWarningDiagnostics(input.evaluator.warnings),
    ...(yield* vercelRealtimeDiagnosticsEffect(projectRoot, normalization.outputs.graph)),
    ...(yield* workersProviderDiagnosticsEffect(projectRoot, normalization.outputs.graph)),
    ...taskOptionDiagnostics(normalization.outputs.graph),
    ...deprecatedTaskOptionDiagnostics(normalization.outputs.graph),
    ...extracted.flatMap((entry) =>
      checkConventions({
        descriptor: conventionDescriptor(entry.descriptor.kind, entry.descriptor.id),
        sourcePath: entry.reference.module,
        projectRoot,
        location: entry.source,
        exportKind: entry.exportKind,
      }),
    ),
  ]);
  yield* checkSelectedServiceRequirements(projectRoot, normalization.outputs.graph);
  const outputs = {
    ...normalization.outputs,
    diagnostics: `${canonicalJson(diagnostics)}\n`,
    manifest: normalization.activatable ? normalization.outputs.manifest : "",
  } satisfies GeneratedOutputs;
  return yield* emitCheckResultEffect(
    projectRoot,
    input.outputDirectory,
    diagnostics,
    outputs,
    normalization.graphHash,
    input.config,
  );
});
