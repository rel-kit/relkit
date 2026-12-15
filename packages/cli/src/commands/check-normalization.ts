/**
 * Normalizes a successful descriptor evaluation, checks graph-selected native
 * services and publishes one diagnostic/artifact cohort. Registry writes retain
 * their existing ordering; typed adapter failures remain owned by checkProject.
 */
import { canonicalJson } from "relkit/contracts";
import {
  checkConventions,
  extractDescriptors,
  finishCheckPlanEffect,
  normalizeCompilation,
  planTypecheck,
  publicFunctionKeys,
  resolvedIdentities,
  storedIdOf,
} from "../compiler/index.js";
import { sortDiagnostics, type Diagnostic } from "relkit/diagnostics";
import { resolve } from "node:path";
import { Effect } from "effect";
import { cliTry } from "../cli-errors.js";
import { observeCli } from "../cli-runtime.js";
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
import { applyCheckLevels, checkBooleanDiagnostics } from "../compiler/check-levels.js";
import { nameDiagnostics } from "../compiler/name-checks.js";
import { identityMoveDiagnosticsEffect } from "./check-identity-moves.js";
import { conventionDescriptor, evaluatorWarningDiagnostics } from "./check-support.js";
import { taskOptionDiagnostics } from "./task-option-warnings.js";
import { jobRoutingDiagnostics } from "./job-routing-note.js";
import { emailOutboxDiagnostics } from "./email-outbox-note.js";
import { emailEngineDiagnostics } from "./check-email-engine.js";
import { pdfEngineDiagnostics } from "./check-pdf-engine.js";
import { templateDiagnostics, withTemplateSources } from "./check-templates.js";
import { templateTypeDiagnostics, writeTemplateChecksEffect } from "./check-template-checks.js";
import type { evaluateCheckSources } from "./check-evaluation.js";
import type { CheckOptions, PendingCheck } from "./check.types.js";
import type { CompilerRun } from "../compiler/typescript-compiler.js";
import type { CheckResult } from "./check-result.types.js";

/**
 * Produces normalized graph outputs and publishes the declaration registries they name.
 * @param projectRoot - Application and package resolution root.
 * @param input - The same evaluated generation and source facts.
 * @param options - Compilation mode selected by the caller.
 * @returns Normalized outputs and descriptor provenance.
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
  // Template files are checked against the boundary of src/templates, never evaluated.
  const sources = yield* cliTry("project.templateSources", () =>
    withTemplateSources(projectRoot, discoverySources),
  );
  const normalization = yield* cliTry("project.normalize", () =>
    normalizeCompilation({
      evaluator,
      // The descriptors were just extracted from this evaluation; normalization reuses them.
      extracted,
      projectRoot,
      sources,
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
      writeContextRegistryEffect(
        extracted,
        projectRoot,
        config.generatedDirectory,
        identities,
        publicFunctionKeys(normalization.descriptors),
      ),
      writeTemplateChecksEffect(normalization.descriptors, projectRoot, config.generatedDirectory),
    ],
    { concurrency: 3 },
  );
  options.onWatchIndex?.(normalization.watch);
  return { normalization, extracted };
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
  const normalized = normalizeCheckEvaluation(projectRoot, input, options);
  const { normalization, extracted } = yield* observeCli("project.normalize", normalized);
  const identities = resolvedIdentities(normalization.descriptors);
  const untested = yield* checkSelectedRequirements(
    projectRoot,
    normalization.outputs.runtimeIntegrations,
  );
  const diagnostics = [
    ...untested,
    ...normalization.diagnostics,
    ...evaluatorWarningDiagnostics(input.evaluator.warnings),
    ...checkBooleanDiagnostics(
      input.config.check,
      projectRoot,
      options.configPath ?? resolve(projectRoot, "relkit.config.ts"),
    ),
    ...nameDiagnostics(extracted, identities),
    ...(yield* identityMoveDiagnosticsEffect(projectRoot, extracted, identities)),
    ...taskOptionDiagnostics(normalization.outputs.graph),
    ...jobRoutingDiagnostics(normalization.outputs.graph),
    ...emailOutboxDiagnostics(normalization.outputs.graph, options.mode),
    ...emailEngineDiagnostics(projectRoot, normalization.outputs.graph),
    ...pdfEngineDiagnostics(projectRoot, normalization.outputs.graph),
    ...templateDiagnostics(projectRoot, normalization.descriptors, input.config.generatedDirectory),
    ...extracted.flatMap((entry) =>
      checkConventions({
        descriptor: conventionDescriptor(entry.descriptor.kind, storedIdOf(identities, entry)),
        sourcePath: entry.reference.module,
        projectRoot,
        location: entry.source,
        exportKind: entry.exportKind,
        exportName: entry.exportName,
      }),
    ),
  ];
  yield* checkSelectedServiceRequirements(projectRoot, normalization.outputs.graph);
  const prepared = {
    projectRoot,
    outputDirectory: input.outputDirectory,
    diagnostics,
    outputs: {
      ...normalization.outputs,
      manifest: normalization.activatable ? normalization.outputs.manifest : "",
    },
    ...(normalization.graphHash === undefined ? {} : { graphHash: normalization.graphHash }),
    config: input.config,
  };
  const { generatedDirectory, check: rules } = input.config;
  const { stage } = options;
  if (options.typecheck === false) return yield* publishCheck(prepared, []);
  if (stage?.kind === "prepare") {
    const planned = yield* cliTry("project.typecheckPlan", () =>
      planTypecheck(projectRoot, generatedDirectory, rules),
    );
    if (planned !== undefined) {
      stage.pending({ ...prepared, plan: planned.plan }, planned.compilerArgs);
      // The last stage publishes the check; nothing reads this result.
      return unpublished(prepared);
    }
  }
  const compiler = yield* CliCompiler;
  return yield* publishCheck(
    prepared,
    yield* compiler.typecheck(projectRoot, generatedDirectory, rules),
  );
});

/**
 * Finishes a prepared check with the outcome of its compiler.
 * @param check - Check another process prepared.
 * @param run - Outcome of the compiler.
 * @returns Content-aware generated artifact results and sorted diagnostics.
 */
export const finishPendingCheck = Effect.fn("Project.finishPendingCheck")(function* (
  check: PendingCheck,
  run: CompilerRun,
) {
  return yield* publishCheck(
    check,
    yield* finishCheckPlanEffect(check.projectRoot, check.plan, run),
  );
});

/** Publishes the diagnostics and artifacts of a check whose type diagnostics are known. */
const publishCheck = Effect.fn("Project.publishCheck")(function* (
  check: Omit<PendingCheck, "plan">,
  typeDiagnostics: readonly Diagnostic[],
) {
  const diagnostics = sortDiagnostics(
    applyCheckLevels(
      [...templateTypeDiagnostics(typeDiagnostics, check.projectRoot), ...check.diagnostics],
      check.config.check,
    ),
  );
  return yield* emitCheckResultEffect(
    check.projectRoot,
    check.outputDirectory,
    diagnostics,
    { ...check.outputs, diagnostics: `${canonicalJson(diagnostics)}\n` },
    check.graphHash,
    check.config,
  );
});

/** The result of a stage that leaves publication to the last one. */
function unpublished(check: Omit<PendingCheck, "plan">): CheckResult {
  return {
    ok: true,
    activatable: false,
    projectRoot: check.projectRoot,
    generatedDirectory: check.outputDirectory,
    diagnostics: [],
    outputs: check.outputs,
  };
}
