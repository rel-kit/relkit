/**
 * Normalizes a successful descriptor evaluation, checks graph-selected native
 * services and publishes one diagnostic/artifact cohort. Registry writes retain
 * their existing ordering; typed adapter failures remain owned by checkProject.
 */
import { isImportedMember } from "../compiler/imported-members.js";
import { withImportedEntityNodes } from "../compiler/import-database-nodes.js";
import { importMigrationDiagnostics } from "../compiler/import-migration-check.js";
import { importRequirementDiagnostics } from "../compiler/import-requirements-check.js";
import { withImportedServiceFacts } from "../compiler/import-service-facts.js";
import {
  checkConventions,
  extractDescriptors,
  normalizeCompilation,
  publicFunctionKeys,
  resolvedIdentities,
  storedIdOf,
} from "../compiler/index.js";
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
import { completeCheck } from "./check-completion.js";
import { checkBooleanDiagnostics } from "../compiler/check-levels.js";
import {
  exportedNotificationServices,
  notificationExportDiagnostics,
} from "../compiler/check-probes/notification-export-checks.js";
import { notificationBroadcastDiagnostics } from "../compiler/check-probes/notification-broadcast-checks.js";
import { notificationOptionDiagnostics } from "../compiler/check-probes/notification-option-checks.js";
import { notificationProviderDiagnostics } from "../compiler/check-probes/notification-provider-checks.js";
import { notificationCallerDiagnostics } from "../compiler/check-probes/notification-callers.js";
import { notificationServiceDiagnostics } from "../compiler/check-probes/notification-service-checks.js";
import { nameDiagnostics } from "../compiler/name-checks.js";
import { identityMoveDiagnosticsEffect } from "./check-identity-moves.js";
import { conventionDescriptor, evaluatorWarningDiagnostics } from "./check-support.js";
import { taskOptionDiagnostics } from "./task-option-warnings.js";
import { jobRoutingDiagnostics } from "./job-routing-note.js";
import { outboxDiagnostics } from "./outbox-note.js";
import { emailEngineDiagnostics } from "./check-email-engine.js";
import { pdfEngineDiagnostics } from "./check-pdf-engine.js";
import { templateDiagnostics, withTemplateSources } from "./check-templates.js";
import { writeTemplateChecksEffect } from "./check-template-checks.js";
import type { evaluateCheckSources } from "./check-evaluation.js";
import type { CheckOptions, PreparedCheck } from "./check.types.js";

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
  // Each import's entities join the database service it is bound to before the graph is built.
  const bound = withImportedEntityNodes(
    yield* cliTry("project.extract", () =>
      extractDescriptors(evaluator, { projectRoot, sources: discoverySources }),
    ),
  );
  const extracted = withImportedServiceFacts(bound.extracted);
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
      writeEventRegistryEffect(extracted, projectRoot, config.generatedDirectory, identities),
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
  return { normalization, extracted, importDiagnostics: bound.diagnostics };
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
  const { normalization, extracted, importDiagnostics } = yield* observeCli(
    "project.normalize",
    normalized,
  );
  const identities = resolvedIdentities(normalization.descriptors);
  const untested = yield* checkSelectedRequirements(
    projectRoot,
    normalization.outputs.runtimeIntegrations,
  );
  const notifying = exportedNotificationServices(projectRoot, normalization.descriptors);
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
    ...importDiagnostics,
    ...importMigrationDiagnostics(projectRoot, extracted),
    ...importRequirementDiagnostics(
      extracted,
      normalization.descriptors.find((entry) => entry.kind === "app")?.value,
      identities,
    ),
    ...notificationServiceDiagnostics(extracted, normalization.descriptors, notifying),
    ...notificationCallerDiagnostics(normalization.descriptors),
    ...notificationExportDiagnostics(normalization.descriptors, notifying),
    ...notificationOptionDiagnostics(normalization.descriptors),
    ...notificationBroadcastDiagnostics(normalization.descriptors),
    ...notificationProviderDiagnostics(normalization.descriptors),
    ...taskOptionDiagnostics(normalization.outputs.graph),
    ...jobRoutingDiagnostics(normalization.outputs.graph),
    ...outboxDiagnostics(normalization.outputs.graph, options.mode),
    ...emailEngineDiagnostics(projectRoot, normalization.outputs.graph),
    ...pdfEngineDiagnostics(projectRoot, normalization.outputs.graph),
    ...templateDiagnostics(projectRoot, normalization.descriptors, input.config.generatedDirectory),
    ...extracted
      .filter((entry) => !isImportedMember(entry.descriptor.kind, entry.reference))
      .flatMap((entry) =>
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
  const prepared: PreparedCheck = {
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
  options.onPrepared?.(prepared);
  return yield* completeCheck(prepared, options);
});
