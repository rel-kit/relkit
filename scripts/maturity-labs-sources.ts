/** Which files inside Core packages belong to a Labs feature, for the maturity check. */
/**
 * Labs sources inside Core packages, by owning feature; their declarations carry `@experimental`.
 * A file is exempt from the Core tag check only while one of its features is Labs, so moving a
 * feature to Core fails until its tags go. Shared option and context types tag Labs members only.
 */
export const LABS_SOURCES_BY_FEATURE: Readonly<Record<string, readonly string[]>> = {
  Emails: [
    "packages/relkit/src/graph/template-nodes.types.ts",
    "packages/relkit/src/providers-local/emails/outbox.ts",
    "packages/relkit/src/providers-local/emails/outbox.types.ts",
    "packages/testing/src/application-emails.ts",
    "packages/testing/src/emails-conformance.ts",
    "packages/testing/src/emails-conformance.types.ts",
    "packages/cli/src/cli-help-add-templates.ts",
    "packages/create-relkit/src/add-types.ts",
    "packages/relkit/src/inspector-api/template-authority.ts",
  ],
  "Exported services": [
    "packages/relkit/src/functions/client-maps.types.ts",
    "packages/relkit/src/functions/function-context.types.ts",
    "packages/relkit/src/services/export-props.ts",
    "packages/relkit/src/services/export-service.ts",
    "packages/relkit/src/services/export-service.types.ts",
    "packages/relkit/src/services/export-runtime.ts",
    "packages/relkit/src/services/export-contract.ts",
    "packages/relkit/src/services/export-contract.types.ts",
    "packages/relkit/src/services/define-service.types.ts",
    "packages/relkit/src/routes/define-middleware.ts",
    "packages/relkit/src/routes/define-owned-middleware.ts",
    "packages/relkit/src/routes/owned-middleware.types.ts",
    "packages/cli/src/scaffolding/render-service-export.ts",
    "packages/relkit/src/invocation/kept-definition.ts",
    "packages/relkit/src/services/export-members.ts",
    "packages/relkit/src/services/import-checks.ts",
    "packages/relkit/src/services/import-context.ts",
    "packages/relkit/src/services/import-entries.ts",
    "packages/relkit/src/services/import-instance.ts",
    "packages/relkit/src/services/import-names.ts",
    "packages/relkit/src/services/import-errors.ts",
    "packages/relkit/src/services/import-env.ts",
    "packages/relkit/src/services/import-requirements.ts",
    "packages/relkit/src/services/import-hooks.ts",
    "packages/relkit/src/services/import-state.types.ts",
    "packages/relkit/src/services/import-service.ts",
    "packages/relkit/src/services/import-options.types.ts",
    "packages/cli/src/compiler/context-registry-imports.ts",
    "packages/cli/src/compiler/import-requirements-check.ts",
    "packages/relkit/src/graph/import-provenance.types.ts",
  ],
  PDFs: [
    "packages/relkit/src/graph/template-nodes.types.ts",
    "packages/cli/src/cli-help-add-templates.ts",
    "packages/create-relkit/src/add-types.ts",
    "packages/relkit/src/inspector-api/template-authority.ts",
  ],
};
