/**
 * Exposes compiler-owned discovery, checking and deterministic artifact APIs.
 * Optional typecheck journals are preparation authorities; ordinary authoring
 * checks and synchronous compatibility exports preserve their existing behavior.
 */
export * from "./conventions.js";
export * from "./activation-fingerprint.js";
export * from "./config-loader.js";
export * from "./discovery/ast-prefilter.js";
export * from "./discovery/application-layout.js";
export * from "./source-resolution.service.js";
export { AuthoredSourceInspectionError } from "./discovery/source-path-policy.js";
export * from "./source-resolution.types.js";
export { SourceResolutionError } from "./source-resolution-options.js";
export * from "./layout-contract.js";
export * from "./discovery/evaluator.js";
export * from "./discovery/evaluator-warm.js";
export * from "./discovery/extract.js";
export * from "./discovery/source-map.js";
export { retainParsedSources } from "./discovery/parsed-sources.js";
export * from "./discovery/source-id.js";
export * from "./generate-manifest.js";
export * from "./event-registry.js";
export * from "./context-registry.js";
export { publicFunctionKeys } from "./context-registry-identities.js";
export * from "./generated-artifacts.js";
export * from "./integration-package-resolution.js";
export * from "./normalize.js";
export * from "./project-typecheck.js";
export { TypecheckInputs, typecheckInputsLayer } from "./typecheck-inputs.service.js";
export { TypecheckInputError } from "./typecheck-inputs-error.js";
export type { TypecheckInputOperations, TypecheckInputWitness } from "./typecheck-inputs.types.js";
export * from "./route-module-checks.js";
export * from "./template-checks.js";
export * from "./template-files.js";
export * from "./template-tsconfig.js";
export { descriptorTemplate, templatePath, TEMPLATE_FOLDERS } from "./normalize-graph-templates.js";
export type { DescriptorTemplate } from "./normalize-graph-templates.js";
export * from "./route-file.js";
export * from "./runtime-integration-plan.js";
export * from "./runtime-integration-imports.js";
export * from "./watch.js";
export * from "./jobs/discover.js";
export * from "./jobs/names.js";
export * from "./jobs/diagnostics.js";
export * from "./jobs/provider-requirements.js";
export * from "./jobs/replay-diagnostics.js";
export * from "./jobs/build-id.js";
export * from "./jobs/manifest.js";
export { JobsManifest as JobsManifestSchema } from "./jobs/manifest-schema.js";
export { LoadedToolingConfigSchema } from "./config-loader-types.js";
export * from "./jobs/worker-entries.js";
