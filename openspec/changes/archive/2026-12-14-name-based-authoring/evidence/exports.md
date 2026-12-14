# Export map evidence (task 7.1)

Taken on 2026-12-14 on the branch `name-based-authoring`, before task 7.2 added
`relkit/agents/adapter`, from base commit `5a8f84da67959dccf0f5d66aef4ba4cfd37e53e0` with the
change's work uncommitted in the tree. Rerun from the repository root:

```sh
bun scripts/export-importers.ts          # this report, five importers per area
bun scripts/export-importers.ts --full   # every importer
```

The script reads the export keys of `packages/relkit/package.json` and every text file Git tracks
or would track (`.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.md`, `.mdx`, `.astro`) under these roots:

| Area         | Files                                                                                                                                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| generated    | A quoted path in `packages/cli/src` or `packages/create-relkit/src` that is not the file's own import, outside migration rules, check probes, rename and the editor plugin: code the CLI and the creator write into an application. |
| packages     | `packages/*` (but their `tests`, `scripts` and `docs`) and `apps/inspector`.                                                                                                                                                        |
| integrations | `integrations/packages/*` (but their `tests` and `scripts`).                                                                                                                                                                        |
| templates    | `templates/default/v1`.                                                                                                                                                                                                             |
| examples     | `examples/commerce`.                                                                                                                                                                                                                |
| docs         | `apps/docs` (content, examples, components; not its scripts and tests), `packages/*/docs`, `.agents/skills/relkit`.                                                                                                                 |
| tests        | `tests`, `scripts`, package and integration tests, and the docs site's scripts and tests. Shown, but they do not keep a path alive.                                                                                                 |

A file imports a path when it names it in quotes (`"relkit/agents"`, `'relkit/agents'` or in
backticks); in script files the file's own imports come from the TypeScript pre-processor, so a
generator's own import is not counted as code it writes. Any quoted mention counts, comments and
prose included, so the script errs toward "imported": the list of unused paths is conservative.
Left out: `apps/docs/content/_snippets`
(copies of docs examples and generated fragments), any `.relkit/` folder (generated output), and
`apps/docs/content/docs/api/public.mdx`, the generated inventory that lists every path. JSON files
are not read: they name paths only in `tsconfig` path maps (`tests/types/tsconfig.json`,
`apps/docs/docgen.examples.json`), which import nothing.

## Checked by hand

Each path was searched with ``git grep -lE "[\"'`]relkit/<path>[\"'`]"`` over the same roots
plus untracked files, and the result compared with `--full`:

| Path                             | By hand                                                                                                                                                                                                                         | Script                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `relkit/agents/capture`          | `scripts/first-party-exports.ts`, `tests/types/tsconfig.json`                                                                                                                                                                   | tests: `scripts/first-party-exports.ts`; no product importer         |
| `relkit/agents/agent-validation` | five LangChain sources (`define-agent-build.ts`, `define-agent-validation.ts`, `define-graph-build.ts`, `graph-definition.ts`, `graph-node-validation-value.ts`), `scripts/first-party-exports.ts`, `tests/types/tsconfig.json` | integrations: the same five; tests: `scripts/first-party-exports.ts` |
| `relkit/observability/telemetry` | `integrations/packages/otlp/src/otlp.ts`, `integrations/packages/sentry/src/sentry.ts`, `scripts/boundary-imports.ts`, `scripts/check-boundaries.ts`, `apps/docs/docgen.examples.json`, `tests/types/tsconfig.json`             | integrations: the same two; tests: the two scripts                   |

They agree except for the JSON path maps, which the script leaves out on purpose.

## Report

| Path                                         | generated | packages | integrations | templates | examples | docs | tests |
| -------------------------------------------- | --------: | -------: | -----------: | --------: | -------: | ---: | ----: |
| `relkit`                                     |        37 |       79 |           15 |        17 |        2 |  190 |   326 |
| `relkit/agent-adapters`                      |         0 |        6 |            8 |         0 |        0 |   60 |    10 |
| `relkit/agents`                              |         3 |        9 |           12 |         7 |        2 |  213 |    90 |
| `relkit/agents/client-events`                |         0 |        0 |            0 |         0 |        0 |    6 |     0 |
| `relkit/agents/agent-client`                 |         0 |        0 |            8 |         0 |        0 |    0 |     1 |
| `relkit/agents/agent-telemetry`              |         0 |        0 |           69 |         0 |        0 |    0 |     1 |
| `relkit/agents/agent-validation`             |         0 |        0 |            5 |         0 |        0 |    0 |     1 |
| `relkit/agents/agent-validation-schema`      |         0 |        0 |            2 |         0 |        0 |    0 |     1 |
| `relkit/agents/agent-validation-value`       |         0 |        0 |            3 |         0 |        0 |    0 |     1 |
| `relkit/agents/approval`                     |         0 |        0 |            6 |         0 |        0 |    1 |     1 |
| `relkit/agents/capture`                      |         0 |        0 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/capture-policy`               |         0 |        0 |            2 |         0 |        0 |    2 |     1 |
| `relkit/agents/client-contract-schema.types` |         0 |        0 |            1 |         0 |        0 |    0 |     1 |
| `relkit/agents/define-agent-error`           |         0 |        0 |            5 |         0 |        0 |    0 |     1 |
| `relkit/agents/define-agent-limits`          |         0 |        0 |            2 |         0 |        0 |    2 |     1 |
| `relkit/agents/define-agent-support`         |         0 |        0 |            2 |         0 |        0 |    0 |     1 |
| `relkit/agents/generated-function`           |         0 |        0 |            3 |         0 |        0 |    0 |     1 |
| `relkit/agents/model-selection`              |         0 |        0 |            1 |         0 |        0 |    0 |     3 |
| `relkit/agents/observability`                |         0 |        0 |            4 |         0 |        0 |    0 |     1 |
| `relkit/agents/runtime-events`               |         0 |        0 |            4 |         0 |        0 |    1 |     1 |
| `relkit/agents/state-control-requests.types` |         0 |        0 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/state-provider.types`         |         0 |        0 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/state-receipts.types`         |         0 |        0 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/state-thread-requests.types`  |         0 |        0 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/state.types`                  |         0 |        0 |            7 |         0 |        0 |    1 |     1 |
| `relkit/agents/thread-transition`            |         0 |        0 |            0 |         0 |        0 |    0 |     2 |
| `relkit/app`                                 |         0 |        1 |            0 |         0 |        0 |    1 |     4 |
| `relkit/buckets`                             |         1 |        9 |            2 |         5 |        3 |   68 |    28 |
| `relkit/cache`                               |         1 |        7 |            1 |        12 |        2 |   65 |    36 |
| `relkit/config`                              |         2 |       23 |           15 |        35 |        7 |  143 |   105 |
| `relkit/database`                            |        13 |       28 |            7 |         5 |       21 |  139 |    88 |
| `relkit/database/migrations`                 |         0 |        3 |            0 |         0 |        5 |    8 |    10 |
| `relkit/database/server`                     |         5 |        7 |            6 |         0 |        1 |   56 |    32 |
| `relkit/config/resolution`                   |         0 |        0 |            0 |         0 |        0 |    0 |     1 |
| `relkit/contracts`                           |         6 |      324 |           62 |         1 |        0 |   13 |   111 |
| `relkit/contracts/jobs`                      |         3 |       47 |           18 |         0 |        0 |    0 |    12 |
| `relkit/contracts/operation`                 |         0 |      150 |            3 |         0 |        0 |    0 |    27 |
| `relkit/diagnostics`                         |         3 |       73 |            0 |         0 |        0 |  555 |     7 |
| `relkit/diagnostics/codes`                   |         0 |        3 |            0 |         0 |        0 |    0 |     2 |
| `relkit/engine`                              |         2 |       27 |            0 |         0 |        0 |   42 |    33 |
| `relkit/engine/server-runtime`               |         1 |        1 |            0 |         0 |        0 |    0 |     2 |
| `relkit/effect`                              |         0 |        5 |            0 |         5 |        0 |   57 |     6 |
| `relkit/emails`                              |         2 |        3 |            0 |         0 |        4 |   63 |    23 |
| `relkit/emails/provider`                     |         1 |        4 |            8 |         5 |        0 |   17 |    17 |
| `relkit/emails/runtime`                      |         1 |        2 |            0 |         0 |        0 |   23 |     2 |
| `relkit/events`                              |         2 |       12 |            7 |         5 |        1 |   59 |    54 |
| `relkit/events/effect`                       |         0 |        0 |            0 |         0 |        0 |   40 |     0 |
| `relkit/functions`                           |         2 |        9 |            5 |        23 |       30 |  195 |   148 |
| `relkit/functions/descriptor-factory`        |         0 |        0 |            0 |         0 |        0 |    0 |     1 |
| `relkit/graph`                               |         1 |       53 |            0 |         0 |        0 |    1 |    71 |
| `relkit/inspector-api`                       |         3 |        8 |            0 |         0 |        0 |   39 |     8 |
| `relkit/inspector-api/connection`            |         0 |       32 |            0 |         0 |        0 |    0 |    27 |
| `relkit/host`                                |         4 |        6 |            0 |         0 |        0 |    4 |    13 |
| `relkit/invocation`                          |         1 |        6 |           20 |         0 |        0 |   19 |    20 |
| `relkit/jobs`                                |         2 |        5 |           16 |         6 |        2 |  456 |    57 |
| `relkit/jobs/adapter`                        |         0 |       10 |           31 |         0 |        0 |   39 |     6 |
| `relkit/jobs/server`                         |         0 |        0 |            0 |         0 |        0 |   10 |     1 |
| `relkit/observability`                       |         1 |       53 |            7 |         0 |        0 |    9 |    41 |
| `relkit/observability/early`                 |         0 |        3 |            0 |         0 |        0 |    0 |     0 |
| `relkit/observability/query`                 |         0 |        5 |            0 |         0 |        0 |    0 |     2 |
| `relkit/observability/local`                 |         0 |        0 |            0 |         0 |        0 |    0 |     1 |
| `relkit/observability/local/protocol`        |         0 |        2 |            0 |         0 |        0 |    0 |     1 |
| `relkit/observability/local/queue`           |         0 |        0 |            0 |         0 |        0 |    0 |     0 |
| `relkit/observability/local/record`          |         0 |       24 |            0 |         0 |        0 |    0 |    12 |
| `relkit/observability/local/worker-contract` |         0 |       12 |            0 |         0 |        0 |    0 |     6 |
| `relkit/observability/telemetry`             |         0 |        0 |            2 |         0 |        0 |    0 |     2 |
| `relkit/openapi`                             |         0 |        4 |            0 |         0 |        0 |    1 |     5 |
| `relkit/pdfs`                                |         2 |        2 |            0 |         0 |        2 |   32 |    14 |
| `relkit/pdfs/runtime`                        |         1 |        5 |            0 |         0 |        0 |   20 |     0 |
| `relkit/provider`                            |         0 |        0 |           32 |         4 |        0 |   88 |    18 |
| `relkit/provider/dependencies`               |         0 |       11 |            0 |         0 |        0 |    0 |    10 |
| `relkit/providers-local`                     |         0 |       13 |           12 |         0 |        0 |  269 |    37 |
| `relkit/realtime`                            |         0 |        4 |            0 |         5 |        2 |   27 |    47 |
| `relkit/realtime/operation-id`               |         0 |        1 |            0 |         0 |        0 |    7 |     5 |
| `relkit/realtime/provider`                   |         0 |        7 |            3 |         0 |        0 |   23 |     3 |
| `relkit/routes`                              |         3 |       11 |            0 |        22 |       23 |  151 |    94 |
| `relkit/runtime`                             |         1 |       31 |            1 |         0 |        0 |    3 |    14 |
| `relkit/runtime/bun`                         |         0 |        3 |            0 |         0 |        0 |    3 |     4 |
| `relkit/runtime/bun/sqlite`                  |         0 |        1 |            3 |         0 |        1 |    3 |     7 |
| `relkit/runtime/node`                        |         0 |        5 |            0 |         0 |        0 |    4 |     6 |
| `relkit/runtime/node/sqlite`                 |         0 |        1 |            0 |         0 |        1 |    3 |     3 |
| `relkit/runtime-effect`                      |         1 |       47 |            0 |         0 |        0 |    6 |    11 |
| `relkit/runtime-effect/logger`               |         0 |       16 |            0 |         0 |        0 |    0 |     8 |
| `relkit/runtime-hono`                        |         0 |        4 |            0 |         0 |        0 |   24 |    49 |
| `relkit/runtime-hono/ag-ui`                  |         1 |        1 |            0 |         0 |        0 |    0 |     1 |
| `relkit/runtime-hono/prepared`               |         1 |        3 |            0 |         0 |        0 |    0 |     4 |
| `relkit/runtime-hono/mcp`                    |         1 |        1 |            0 |         0 |        0 |    0 |     1 |
| `relkit/runtime-hono/scalar`                 |         1 |        1 |            0 |         0 |        0 |    0 |     1 |
| `relkit/schema`                              |         6 |       33 |           36 |         0 |        2 |  101 |   274 |
| `relkit/services`                            |         0 |        4 |            0 |        12 |       11 |   60 |    63 |
| `relkit/tasks`                               |         1 |        2 |            2 |         6 |        3 |   52 |    19 |
| `relkit/tools`                               |         0 |        3 |           13 |         6 |        1 |   63 |    29 |

Paths with no importer outside tests and scripts:

- `relkit/agents/capture` (tests and scripts: 1)
- `relkit/agents/state-control-requests.types` (tests and scripts: 1)
- `relkit/agents/state-provider.types` (tests and scripts: 1)
- `relkit/agents/state-receipts.types` (tests and scripts: 1)
- `relkit/agents/state-thread-requests.types` (tests and scripts: 1)
- `relkit/agents/thread-transition` (tests and scripts: 2)
- `relkit/config/resolution` (tests and scripts: 1)
- `relkit/functions/descriptor-factory` (tests and scripts: 1)
- `relkit/observability/local` (tests and scripts: 1)
- `relkit/observability/local/queue`

Importers per path:

- `relkit`
  - generated: `packages/cli/src/auth/auth-migration.ts`, `packages/cli/src/cli-command.ts`, `packages/cli/src/cli-help-builders.ts`, `packages/cli/src/cli-help-model.ts`, `packages/cli/src/commands/build-module-links.ts`, and 32 more
  - packages: `apps/inspector/app/logs/log-toolbar.tsx`, `apps/inspector/app/overview/use-overview-signals.ts`, `apps/inspector/lib/development-failure.test.ts`, `apps/inspector/lib/development-failure.ts`, `apps/inspector/lib/graph-layout.ts`, and 74 more
  - integrations: `integrations/packages/inngest/src/index.ts`, `integrations/packages/inngest/src/runtime/index.ts`, `integrations/packages/inngest/src/runtime/support.ts`, `integrations/packages/inngest/src/runtime/task-binding.ts`, `integrations/packages/langchain/src/define-agent.ts`, and 10 more
  - templates: `templates/default/v1/agent/.agents/skills/relkit/SKILL.md`, `templates/default/v1/agent/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/agent/.agents/skills/relkit/references/http-apis.md`, `templates/default/v1/api/.agents/skills/relkit/SKILL.md`, `templates/default/v1/api/.agents/skills/relkit/references/data-apis.md`, and 12 more
  - examples: `examples/commerce/scripts/seed.ts`, `examples/commerce/src/routes/middleware/order-auth.middleware.ts`
  - docs: `.agents/skills/relkit/SKILL.md`, `.agents/skills/relkit/references/data-apis.md`, `.agents/skills/relkit/references/http-apis.md`, `apps/docs/blume.config.ts`, `apps/docs/content/_setup/database.mdx`, and 185 more
  - tests: `apps/docs/scripts/api-related.ts`, `apps/docs/scripts/build-llms-api.ts`, `apps/docs/scripts/build-llms.ts`, `apps/docs/scripts/build-package-docs.ts`, `apps/docs/scripts/check-orders-tutorial.ts`, and 321 more
- `relkit/agent-adapters`
  - packages: `packages/relkit/src/agent-adapters/adapter.ts`, `packages/relkit/src/agent-adapters/protocol-events.ts`, `packages/relkit/src/agents/define-agent.ts`, `packages/testing/src/agents-conformance-fixture.ts`, `packages/testing/src/agents-conformance.ts`, and 1 more
  - integrations: `integrations/packages/ai-sdk/src/adapter-runtime.ts`, `integrations/packages/ai-sdk/src/adapter.ts`, `integrations/packages/ai-sdk/src/runtime-content.ts`, `integrations/packages/ai-sdk/src/runtime-invoke.ts`, `integrations/packages/ai-sdk/src/runtime-invoke.types.ts`, and 3 more
  - docs: `apps/docs/content/docs/api/agent-adapters.mdx`, `apps/docs/content/docs/api/agent-adapters/agentaccesscheck.mdx`, `apps/docs/content/docs/api/agent-adapters/agentaccessdecision.mdx`, `apps/docs/content/docs/api/agent-adapters/agentaccessrequest.mdx`, `apps/docs/content/docs/api/agent-adapters/agentadapteragent.mdx`, and 55 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `integrations/packages/langchain/tests/model-profile.test.ts`, `packages/relkit/tests/runtime-hono/agent-protocol-event-types.test.ts`, `scripts/maturity-features.ts`, `tests/agents/protocol-version.test.ts`, and 5 more
- `relkit/agents`
  - generated: `packages/cli/src/commands/build-server-agents.ts`, `packages/cli/src/compiler/generate-manifest-format.ts`, `packages/cli/src/scaffolding/render-ai-sources.ts`
  - packages: `packages/cli/build-support-fixture.ts`, `packages/cli/src/compiler/check-probes/agent-model-deprecation.ts`, `packages/cli/src/migration/code-rules/agent-runtime.ts`, `packages/relkit/src/agents/agent-client-chat.ts`, `packages/relkit/src/agents/agent-client-controls.ts`, and 4 more
  - integrations: `integrations/packages/ai-sdk/README.md`, `integrations/packages/ai-sdk/src/adapter.ts`, `integrations/packages/ai-sdk/src/runtime-content.ts`, `integrations/packages/ai-sdk/src/runtime-invoke.types.ts`, `integrations/packages/langchain/README.md`, and 7 more
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/agent-apis.md`, `templates/default/v1/agent/src/services/hello/agents/assistant.agent.ts`, `templates/default/v1/api/.agents/skills/relkit/references/agent-apis.md`, `templates/default/v1/fullstack/.agents/skills/relkit/references/agent-apis.md`, `templates/default/v1/fullstack/src/services/hello/agents/assistant.agent.ts`, and 2 more
  - examples: `examples/commerce/src/services/orders/agents/order-deep.agent.ts`, `examples/commerce/src/services/orders/agents/order-support.agent.ts`
  - docs: `.agents/skills/relkit/references/agent-apis.md`, `apps/docs/content/blog/introducing-relkit.mdx`, `apps/docs/content/docs/api/agents.mdx`, `apps/docs/content/docs/api/agents/agent_observability_protocol.mdx`, `apps/docs/content/docs/api/agents/agent_observability_version.mdx`, and 208 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `apps/docs/tests/ai-learning.test.ts`, `integrations/packages/ai-sdk/tests/model-profile.test.ts`, `integrations/packages/langchain/tests/agent-connection.test.ts`, `integrations/packages/langchain/tests/ai-test-matrix.test.ts`, and 85 more
- `relkit/agents/client-events`
  - docs: `apps/docs/content/docs/api/agents.mdx`, `apps/docs/content/docs/api/agents/agentclientevents.mdx`, `apps/docs/content/docs/api/agents/agentclienteventseffect.mdx`, `apps/docs/content/docs/api/app/agentclientevent.mdx`, `apps/docs/content/docs/api/app/agentprogressevent.mdx`, and 1 more
- `relkit/agents/agent-client`
  - integrations: `integrations/packages/langchain/src/adapter.ts`, `integrations/packages/langchain/src/client-contract-metadata.ts`, `integrations/packages/langchain/src/client-contract-metadata.types.ts`, `integrations/packages/langchain/src/define-agent-build.ts`, `integrations/packages/langchain/src/define-agent.ts`, and 3 more
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/agent-telemetry`
  - integrations: `integrations/packages/langchain/src/agent-invocation.ts`, `integrations/packages/langchain/src/client-contract-metadata.ts`, `integrations/packages/langchain/src/client-contract-schema.ts`, `integrations/packages/langchain/src/deepagent-bucket-backend.ts`, `integrations/packages/langchain/src/deepagent-bucket-delete.ts`, and 64 more
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/agent-validation`
  - integrations: `integrations/packages/langchain/src/define-agent-build.ts`, `integrations/packages/langchain/src/define-agent-validation.ts`, `integrations/packages/langchain/src/define-graph-build.ts`, `integrations/packages/langchain/src/graph-definition.ts`, `integrations/packages/langchain/src/graph-node-validation-value.ts`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/agent-validation-schema`
  - integrations: `integrations/packages/langchain/src/define-graph-node.ts`, `integrations/packages/langchain/src/graph-node-schema-validation.ts`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/agent-validation-value`
  - integrations: `integrations/packages/langchain/src/define-graph-node.ts`, `integrations/packages/langchain/src/define-graph.ts`, `integrations/packages/langchain/src/graph-subgraph.ts`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/approval`
  - integrations: `integrations/packages/langchain/src/runtime-approval-decision.ts`, `integrations/packages/langchain/src/runtime-tool-adapter.ts`, `integrations/packages/langchain/src/runtime-tool-events.ts`, `integrations/packages/langchain/src/runtime-tool-invocation.ts`, `integrations/packages/langchain/src/runtime-tools.ts`, and 1 more
  - docs: `apps/docs/content/docs/api/integrations/langchain/agentapprovalhandler.mdx`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/capture`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/capture-policy`
  - integrations: `integrations/packages/langchain/src/agent-invocation.ts`, `integrations/packages/langchain/src/runtime-invoke.ts`
  - docs: `apps/docs/content/docs/changelog/v0-11.mdx`, `apps/docs/content/guides/upgrade/relkit-0-11.mdx`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/client-contract-schema.types`
  - integrations: `integrations/packages/langchain/src/client-contract-schema.ts`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/define-agent-error`
  - integrations: `integrations/packages/langchain/src/client-contract-metadata.ts`, `integrations/packages/langchain/src/define-agent-deep.ts`, `integrations/packages/langchain/src/define-agent-native-middleware.ts`, `integrations/packages/langchain/src/define-agent-native-tools.ts`, `integrations/packages/langchain/src/define-agent-validation.ts`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/define-agent-limits`
  - integrations: `integrations/packages/langchain/src/define-agent-build.ts`, `integrations/packages/langchain/src/define-agent.ts`
  - docs: `apps/docs/content/docs/changelog/v0-11.mdx`, `apps/docs/content/guides/upgrade/relkit-0-11.mdx`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/define-agent-support`
  - integrations: `integrations/packages/langchain/src/define-agent-build.ts`, `integrations/packages/langchain/src/define-agent-validation.ts`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/generated-function`
  - integrations: `integrations/packages/langchain/src/agent-invocation.ts`, `integrations/packages/langchain/src/graph-runtime.ts`, `integrations/packages/langchain/src/runtime-invoke.ts`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/model-selection`
  - integrations: `integrations/packages/langchain/src/define-agent-validation.ts`
  - tests: `integrations/packages/langchain/tests/ai-test-matrix.test.ts`, `integrations/packages/langchain/tests/model-selection.test.ts`, `scripts/first-party-exports.ts`
- `relkit/agents/observability`
  - integrations: `integrations/packages/langchain/src/runtime-loop-execution.ts`, `integrations/packages/langchain/src/runtime-loop-telemetry.ts`, `integrations/packages/langchain/src/runtime-loop.ts`, `integrations/packages/langchain/src/runtime.types.ts`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/runtime-events`
  - integrations: `integrations/packages/langchain/src/runtime-native-messages.ts`, `integrations/packages/langchain/src/runtime-native-public.ts`, `integrations/packages/langchain/src/runtime-native-public.types.ts`, `integrations/packages/langchain/src/runtime.types.ts`
  - docs: `apps/docs/content/docs/api/integrations/langchain/agentcontentsink.mdx`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/state-control-requests.types`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/state-provider.types`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/state-receipts.types`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/state-thread-requests.types`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/state.types`
  - integrations: `integrations/packages/langchain/src/graph-continuation-validation.ts`, `integrations/packages/langchain/src/graph-interruption.ts`, `integrations/packages/langchain/src/native-agent-interruption-validation.ts`, `integrations/packages/langchain/src/native-agent-interruption.ts`, `integrations/packages/langchain/src/runtime-native-event-tools.ts`, and 2 more
  - docs: `apps/docs/content/docs/api/integrations/langchain/agentcontentsink.mdx`
  - tests: `scripts/first-party-exports.ts`
- `relkit/agents/thread-transition`
  - tests: `integrations/packages/langchain/tests/thread-transition.test.ts`, `scripts/first-party-exports.ts`
- `relkit/app`
  - packages: `packages/relkit/src/app/index.ts`
  - docs: `apps/docs/examples/public-api/context.ts`
  - tests: `packages/relkit/tests/inspector-api/compatibility/actions-refusal.test.ts`, `scripts/first-party-exports.ts`, `scripts/release-package-contract-tables.ts`, `tests/compiler/handle-undeclared.test.ts`
- `relkit/buckets`
  - generated: `packages/cli/src/scaffolding/render-resource-sources.ts`
  - packages: `packages/relkit/src/buckets/define-bucket.ts`, `packages/testing/src/bucket-storage.ts`, `packages/testing/src/bucket-storage.types.ts`, `packages/testing/src/bucket-validation.ts`, `packages/testing/src/buckets-conformance-policy.ts`, and 4 more
  - integrations: `integrations/packages/s3/s3-policy.test.ts`, `integrations/packages/s3/src/runtime/s3.ts`
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/api/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/fullstack/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/minimal/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/tasks/.agents/skills/relkit/references/data-apis.md`
  - examples: `examples/commerce/src/services/assets/buckets/assets.bucket.ts`, `examples/commerce/src/services/orders/buckets/agent-workspace.bucket.ts`, `examples/commerce/src/services/receipts/buckets/receipts.bucket.ts`
  - docs: `.agents/skills/relkit/references/data-apis.md`, `apps/docs/content/blog/introducing-relkit.mdx`, `apps/docs/content/docs/api/buckets.mdx`, `apps/docs/content/docs/api/buckets/asprovider.mdx`, `apps/docs/content/docs/api/buckets/asprovidereffect.mdx`, and 63 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `integrations/packages/langchain/tests/deepagent-acceptance-resources.test.ts`, `integrations/packages/langchain/tests/deepagent-bucket-backend.fixture.ts`, `integrations/packages/langchain/tests/deepagent-bucket-backend.test.ts`, `integrations/packages/langchain/tests/deepagent-bucket-scope.test.ts`, and 23 more
- `relkit/cache`
  - generated: `packages/cli/src/scaffolding/render-resource-sources.ts`
  - packages: `packages/relkit/src/cache/define-cache.ts`, `packages/testing/src/cache-conformance.ts`, `packages/testing/src/cache-conformance.types.ts`, `packages/testing/src/cache-storage-state.ts`, `packages/testing/src/cache-storage.types.ts`, and 2 more
  - integrations: `integrations/packages/redis/src/runtime/provider.ts`
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/agent/.agents/skills/relkit/references/domain-apis.md`, `templates/default/v1/api/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/api/.agents/skills/relkit/references/domain-apis.md`, `templates/default/v1/fullstack/.agents/skills/relkit/references/data-apis.md`, and 7 more
  - examples: `examples/commerce/src/services/orders/cache/prices.cache.ts`, `examples/commerce/src/services/orders/cache/rate-limits.cache.ts`
  - docs: `.agents/skills/relkit/references/data-apis.md`, `.agents/skills/relkit/references/domain-apis.md`, `apps/docs/content/blog/introducing-relkit.mdx`, `apps/docs/content/docs/api/cache.mdx`, `apps/docs/content/docs/api/cache/assertcachedescriptor.mdx`, and 60 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `apps/docs/tests/api-reference.test.ts`, `packages/cli/tests/migration/codemods/dependencies-by-name.test.ts`, `packages/cli/tests/migration/codemods/references-by-name.test.ts`, `packages/cli/tests/rename/rename-dependencies.test.ts`, and 31 more
- `relkit/config`
  - generated: `packages/cli/src/commands/build-server-imports.ts`, `packages/cli/src/compiler/context-registry.ts`
  - packages: `packages/cli/commands-core-build.test.ts`, `packages/cli/commands-protocol.test.ts`, `packages/cli/env.test.ts`, `packages/cli/environment-runtime.test.ts`, `packages/cli/src/commands/env-format.ts`, and 18 more
  - integrations: `integrations/packages/inngest/README.md`, `integrations/packages/inngest/entry-variables.test.ts`, `integrations/packages/mongodb/README.md`, `integrations/packages/mysql/README.md`, `integrations/packages/postgres/README.md`, and 10 more
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/config-environments.md`, `templates/default/v1/agent/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/agent/.agents/skills/relkit/references/jobs-apis.md`, `templates/default/v1/agent/.agents/skills/relkit/references/observability-apis.md`, `templates/default/v1/agent/relkit.config.ts`, and 30 more
  - examples: `examples/auth/relkit.config.ts`, `examples/commerce/relkit.config.ts`, `examples/commerce/src/platform/env.ts`, `examples/data-model/relkit.config.ts`, `examples/data-model/src/platform/env.ts`, and 2 more
  - docs: `.agents/skills/relkit/references/config-environments.md`, `.agents/skills/relkit/references/data-apis.md`, `.agents/skills/relkit/references/jobs-apis.md`, `.agents/skills/relkit/references/observability-apis.md`, `apps/docs/content/docs/api/app/apidocsconfig.mdx`, and 138 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `apps/docs/tests/configuration-file.test.ts`, `apps/docs/tests/module-setup.test.ts`, `integrations/packages/langchain/tests/model-profile.test.ts`, `integrations/packages/mongodb/tests/database-service.test.ts`, and 100 more
- `relkit/database`
  - generated: `packages/cli/src/auth/auth-application.ts`, `packages/cli/src/auth/auth-entities-render.ts`, `packages/cli/src/auth/auth-stale-gate.ts`, `packages/cli/src/commands/build-server-database.ts`, `packages/cli/src/commands/build-server-migrate.ts`, and 8 more
  - packages: `apps/inspector/lib/database-calls.test.ts`, `apps/inspector/lib/database-services.ts`, `apps/inspector/lib/graph-node-meta-capability.ts`, `packages/better-auth/src/activation.ts`, `packages/better-auth/src/auth.service.ts`, and 23 more
  - integrations: `integrations/packages/inngest/held-trigger.test.ts`, `integrations/packages/mongodb/src/providers.ts`, `integrations/packages/mysql/src/providers.ts`, `integrations/packages/otlp/database-telemetry.test.ts`, `integrations/packages/postgres/src/outbox.ts`, and 2 more
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/api/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/fullstack/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/minimal/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/tasks/.agents/skills/relkit/references/data-apis.md`
  - examples: `examples/auth/relkit.config.ts`, `examples/auth/src/services/database/entities/auth.entities.ts`, `examples/auth/src/services/database/service.ts`, `examples/commerce/relkit.config.ts`, `examples/commerce/src/services/database/entities/announcement.entity.ts`, and 16 more
  - docs: `.agents/skills/relkit/references/data-apis.md`, `apps/docs/content/docs/api/app/apptelemetryconfig.mdx`, `apps/docs/content/docs/api/better-auth.mdx`, `apps/docs/content/docs/api/better-auth/authservicelayer.mdx`, `apps/docs/content/docs/api/better-auth/betterauthservicedescriptor.mdx`, and 134 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `integrations/packages/mongodb/tests/conformance/capabilities-conformance.ts`, `integrations/packages/mongodb/tests/conformance/capabilities-entities.ts`, `integrations/packages/mongodb/tests/conformance/mongodb-conformance.ts`, `integrations/packages/mongodb/tests/conformance/replica-conformance.ts`, and 83 more
- `relkit/database/migrations`
  - packages: `packages/relkit/src/database/migration-generator.ts`, `packages/relkit/src/database/migration.ts`, `packages/relkit/src/database/migrations.ts`
  - examples: `examples/auth/src/services/database/migrations/Migration20261206044751_auth.ts`, `examples/auth/src/services/database/migrations/Migration20261206120000_drizzle_timestamps.ts`, `examples/commerce/src/services/database/migrations/Migration20261206044933_initial.ts`, `examples/commerce/src/services/database/migrations/Migration20261209120912_stores.ts`, `examples/data-model/src/services/database/migrations/Migration20261206032515_initial.ts`
  - docs: `apps/docs/content/docs/api/database.mdx`, `apps/docs/content/docs/api/database/migration.mdx`, `apps/docs/content/docs/api/database/sqlparameter.mdx`, `apps/docs/content/docs/api/database/sqlstatement.mdx`, `apps/docs/content/docs/build/database/migrations.mdx`, and 3 more
  - tests: `integrations/packages/mysql/tests/conformance/mysql-conformance.ts`, `packages/relkit/tests/database/contract/fixtures/migrations-mysql/Migration20261210063807_contract.ts`, `packages/relkit/tests/database/contract/fixtures/migrations-postgres/Migration20261210063649_contract.ts`, `packages/relkit/tests/database/contract/fixtures/migrations/Migration20261208092250_contract.ts`, `packages/relkit/tests/database/contract/migration-class.test.ts`, and 5 more
- `relkit/database/server`
  - generated: `packages/cli/src/auth/auth-migration.ts`, `packages/cli/src/auth/auth-run.ts`, `packages/cli/src/commands/build-server-options.ts`, `packages/cli/src/database/migrate-application.ts`, `packages/cli/src/database/migrate-worker.ts`
  - packages: `packages/better-auth/src/relkit-adapter.ts`, `packages/relkit/src/database/migrations.ts`, `packages/relkit/src/database/server.ts`, `packages/testing/src/application-database-services.ts`, `packages/testing/src/test-database-mongo.ts`, and 2 more
  - integrations: `integrations/packages/inngest/held-trigger.test.ts`, `integrations/packages/mongodb/src/database/migration-generator.ts`, `integrations/packages/mongodb/src/database/migrations.ts`, `integrations/packages/mongodb/src/migrations/index.ts`, `integrations/packages/otlp/database-telemetry.test.ts`, and 1 more
  - examples: `examples/data-model/tests/data-model.test.ts`
  - docs: `apps/docs/content/docs/api/database.mdx`, `apps/docs/content/docs/api/database/activatedatabaseservice.mdx`, `apps/docs/content/docs/api/database/applymigrations.mdx`, `apps/docs/content/docs/api/database/builtmigration.mdx`, `apps/docs/content/docs/api/database/causal_cookie.mdx`, and 51 more
  - tests: `integrations/packages/mongodb/tests/conformance/capabilities-conformance.ts`, `integrations/packages/mongodb/tests/conformance/mongodb-conformance.ts`, `integrations/packages/mongodb/tests/conformance/replica-conformance.ts`, `integrations/packages/mongodb/tests/database-migrations.test.ts`, `integrations/packages/mongodb/tests/database-service.test.ts`, and 27 more
- `relkit/config/resolution`
  - tests: `scripts/first-party-exports.ts`
- `relkit/contracts`
  - generated: `packages/cli/src/client-generator/generate-agent-contract-fragments.ts`, `packages/cli/src/client-generator/generate-agent-procedure-fragments.ts`, `packages/cli/src/client-generator/generate-agent-procedures.ts`, `packages/cli/src/client-generator/generate-job-type-calculations.ts`, `packages/cli/src/client-generator/generate-job-type-fragments.ts`, and 1 more
  - packages: `apps/inspector/app/%5Frelkit/backend/[...path]/route.ts`, `apps/inspector/app/application-runtime-types.ts`, `packages/better-auth/src/access.ts`, `packages/better-auth/src/declaration.types.ts`, `packages/better-auth/src/index.ts`, and 319 more
  - integrations: `integrations/packages/ai-sdk/src/runtime/index.ts`, `integrations/packages/inngest/src/index.ts`, `integrations/packages/inngest/src/runtime/runs.ts`, `integrations/packages/inngest/src/runtime/task-binding-support.ts`, `integrations/packages/langchain/src/agent-invocation.ts`, and 57 more
  - templates: `templates/provider-starter/src/runtime.ts`
  - docs: `apps/docs/content/docs/api/client/agentprogress.mdx`, `apps/docs/content/docs/api/integrations/inngest/inngestoptions.mdx`, `apps/docs/content/docs/api/integrations/langchain/agentcontentsink.mdx`, `apps/docs/content/docs/api/integrations/trigger/triggeroptions.mdx`, `apps/docs/content/docs/changelog/v0-9-2.mdx`, and 8 more
  - tests: `apps/docs/scripts/installation-catalog.schemas.ts`, `apps/docs/scripts/installation-catalog.ts`, `apps/docs/scripts/installation-catalog.types.ts`, `integrations/packages/langchain/tests/native-deep-events-public.test.ts`, `integrations/packages/langchain/tests/native-deep-events.helpers.ts`, and 106 more
- `relkit/contracts/jobs`
  - generated: `packages/cli/src/client-generator/generate-job-registry-calculations.ts`, `packages/cli/src/client-generator/generate-job-type-calculations.ts`, `packages/cli/src/client-generator/generate-job-type-fragments.ts`
  - packages: `packages/cli/src/client-generator/generate-public-manifest.ts`, `packages/cli/src/compiler/generated-artifacts.ts`, `packages/cli/src/compiler/jobs/manifest-build.ts`, `packages/cli/src/compiler/jobs/manifest-schema.ts`, `packages/client/src/jobs/content.service.ts`, and 42 more
  - integrations: `integrations/packages/inngest/src/runtime/observe.ts`, `integrations/packages/inngest/src/runtime/run-controls.ts`, `integrations/packages/inngest/src/runtime/run-operations.ts`, `integrations/packages/inngest/src/runtime/run-query.ts`, `integrations/packages/inngest/src/runtime/runs.ts`, and 13 more
  - tests: `integrations/packages/postgres/tests/jobs-crash.test.ts`, `integrations/packages/postgres/tests/worker-modes.test.ts`, `packages/client/tests/compatibility/jobs-watch.test.ts`, `packages/client/tests/jobs/content.test.ts`, `packages/client/tests/jobs/quality-fixture.ts`, and 7 more
- `relkit/contracts/operation`
  - packages: `packages/better-auth/src/native-call.ts`, `packages/cli/dev-check-fixture.ts`, `packages/cli/src/cli-runtime.ts`, `packages/cli/src/commands/dev-capture.service.ts`, `packages/cli/src/commands/dev-local.ts`, and 145 more
  - integrations: `integrations/packages/langchain/src/testing/agents-model-operations.ts`, `integrations/packages/langchain/src/testing/agents-model.ts`, `integrations/packages/langchain/src/testing/agents.ts`
  - tests: `packages/inspector/tests/tool-backend-logs.test.ts`, `packages/testing/tests/runtime/operation-layer.test.ts`, `scripts/build.ts`, `scripts/consumer-install-sample.ts`, `scripts/consumer-installation.ts`, and 22 more
- `relkit/diagnostics`
  - generated: `packages/cli/src/compiler/discovery/evaluator-diagnostics-reporter.ts`, `packages/cli/src/compiler/discovery/evaluator-protocol-schema.ts`, `packages/cli/src/compiler/discovery/evaluator-protocol.types.ts`
  - packages: `packages/cli/error-presentation.test.ts`, `packages/cli/src/command-project.ts`, `packages/cli/src/commands/build-jobs.ts`, `packages/cli/src/commands/build-result.ts`, `packages/cli/src/commands/build.ts`, and 68 more
  - docs: `apps/docs/content/docs/api/cli/build.mdx`, `apps/docs/content/docs/api/cli/check.mdx`, `apps/docs/content/docs/changelog/v0-13-0.mdx`, `apps/docs/content/docs/errors/relkit-add-api-unavailable.mdx`, `apps/docs/content/docs/errors/relkit-add-cancelled.mdx`, and 550 more
  - tests: `apps/docs/scripts/cli-details-shared.ts`, `packages/cli/tests/compiler/check-levels.test.ts`, `packages/cli/tests/compiler/jobs-workflows.test.ts`, `packages/testing/tests/application/entry-fakes.test.ts`, `scripts/maturity-features.ts`, and 2 more
- `relkit/diagnostics/codes`
  - packages: `packages/better-auth/src/auth-schema.ts`, `packages/cli/src/commands/check-failure-code.ts`, `packages/cli/src/main-support.ts`
  - tests: `apps/docs/scripts/generate-error-pages.ts`, `apps/docs/tests/error-pages.test.ts`
- `relkit/engine`
  - generated: `packages/cli/src/commands/build-server-emails.ts`, `packages/cli/src/commands/build-server-imports.ts`
  - packages: `packages/testing/src/application-access.ts`, `packages/testing/src/application-entry-fakes.ts`, `packages/testing/src/application-http.ts`, `packages/testing/src/application-realtime.ts`, `packages/testing/src/application-registry.ts`, and 22 more
  - docs: `apps/docs/content/docs/api/testing/standalonefunctiontarget.mdx`, `apps/docs/content/docs/changelog/v0-13-0.mdx`, `apps/docs/content/docs/changelog/v0-9-1.mdx`, `apps/docs/content/docs/errors/relkit-database-shared.mdx`, `apps/docs/content/docs/errors/relkit-event-materialization-invalid.mdx`, and 37 more
  - tests: `packages/better-auth/tests/access.test.ts`, `packages/cli/tests/migration/asset-url.probe.ts`, `packages/relkit/tests/inspector-api/compatibility/actions-refusal.test.ts`, `packages/testing/tests/application/acquisition-cleanup.test.ts`, `packages/testing/tests/application/acquisition.test.ts`, and 28 more
- `relkit/engine/server-runtime`
  - generated: `packages/cli/src/commands/build-server-imports.ts`
  - packages: `packages/cli/build-server.test.ts`
  - tests: `packages/cli/tests/production-artifacts.test.ts`, `scripts/first-party-exports.ts`
- `relkit/effect`
  - packages: `packages/cli/src/migration/code-rules/effect-calls.ts`, `packages/cli/src/migration/code-rules/removed-aliases.ts`, `packages/relkit/src/functions/function-graph-node.types.ts`, `packages/relkit/src/functions/function-tool.types.ts`, `packages/relkit/src/index.ts`
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/http-apis.md`, `templates/default/v1/api/.agents/skills/relkit/references/http-apis.md`, `templates/default/v1/fullstack/.agents/skills/relkit/references/http-apis.md`, `templates/default/v1/minimal/.agents/skills/relkit/references/http-apis.md`, `templates/default/v1/tasks/.agents/skills/relkit/references/http-apis.md`
  - docs: `.agents/skills/relkit/references/http-apis.md`, `apps/docs/content/docs/api/agents/defineagenteffect.mdx`, `apps/docs/content/docs/api/buckets/definebucketeffect.mdx`, `apps/docs/content/docs/api/cache/definecacheeffect.mdx`, `apps/docs/content/docs/api/config/defineenveffect.mdx`, and 52 more
  - tests: `apps/docs/scripts/api-related.ts`, `apps/docs/scripts/documentation-catalog.ts`, `packages/cli/tests/migration/codemods/route-map.test.ts`, `packages/relkit/tests/app/root-exports.test.ts`, `scripts/boundary-imports.ts`, and 1 more
- `relkit/emails`
  - generated: `packages/cli/src/compiler/template-checks.ts`, `packages/cli/src/scaffolding/render-template-sources.ts`
  - packages: `packages/relkit/src/diagnostics/codes/emails.ts`, `packages/relkit/src/emails/components.ts`, `packages/relkit/src/emails/runtime-errors.ts`
  - examples: `examples/commerce/src/services/orders/emails/order-receipt.email.ts`, `examples/commerce/src/services/orders/functions/send-receipt.function.ts`, `examples/commerce/src/templates/emails/components/email-layout.tsx`, `examples/commerce/src/templates/emails/order-receipt.tsx`
  - docs: `apps/docs/content/docs/api/emails.mdx`, `apps/docs/content/docs/api/emails/body.mdx`, `apps/docs/content/docs/api/emails/button.mdx`, `apps/docs/content/docs/api/emails/codeblock.mdx`, `apps/docs/content/docs/api/emails/codeinline.mdx`, and 58 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `packages/cli/tests/check-email-outbox.test.ts`, `packages/cli/tests/check-template-types.test.ts`, `packages/cli/tests/dev-send-emails.test.ts`, `packages/cli/tests/editor-templates.test.ts`, and 18 more
- `relkit/emails/provider`
  - generated: `packages/cli/src/compiler/context-registry.ts`
  - packages: `packages/relkit/src/emails/provider.ts`, `packages/testing/src/emails-conformance-cases.ts`, `packages/testing/src/emails-conformance.ts`, `packages/testing/src/emails-conformance.types.ts`
  - integrations: `integrations/packages/resend/src/resend.ts`, `integrations/packages/resend/src/runtime/http.ts`, `integrations/packages/resend/src/runtime/resend.ts`, `integrations/packages/ses/src/runtime/ses.ts`, `integrations/packages/ses/src/ses.ts`, and 3 more
  - templates: `templates/email-provider-starter/README.md`, `templates/email-provider-starter/src/http.ts`, `templates/email-provider-starter/src/index.ts`, `templates/email-provider-starter/src/runtime.ts`, `templates/email-provider-starter/tests/conformance.test.ts`
  - docs: `apps/docs/content/docs/api/emails.mdx`, `apps/docs/content/docs/api/emails/defineemailbehavior.mdx`, `apps/docs/content/docs/api/emails/emailattachment.mdx`, `apps/docs/content/docs/api/emails/emailbatchresult.mdx`, `apps/docs/content/docs/api/emails/emailbehaviorvalue.mdx`, and 12 more
  - tests: `integrations/packages/resend/tests/resend.test.ts`, `integrations/packages/ses/tests/ses.test.ts`, `integrations/packages/usesend/tests/usesend.test.ts`, `packages/cli/tests/compiler/email-registry.test.ts`, `packages/testing/tests/emails/emails-conformance.test.ts`, and 12 more
- `relkit/emails/runtime`
  - generated: `packages/cli/src/commands/build-server-emails.ts`
  - packages: `packages/relkit/src/emails/runtime.ts`, `packages/testing/src/application-emails.ts`
  - docs: `apps/docs/content/docs/api/emails.mdx`, `apps/docs/content/docs/api/emails/createemailbindings.mdx`, `apps/docs/content/docs/api/emails/createemailclient.mdx`, `apps/docs/content/docs/api/emails/email_timeout_ms.mdx`, `apps/docs/content/docs/api/emails/emailbinding.mdx`, and 18 more
  - tests: `integrations/packages/resend/tests/resend.test.ts`, `packages/testing/tests/emails/emails-conformance.test.ts`
- `relkit/events`
  - generated: `packages/cli/src/compiler/generate-manifest-format.ts`, `packages/cli/src/scaffolding/render-domain-sources.ts`
  - packages: `packages/relkit/src/events/define-event-function.ts`, `packages/relkit/src/events/define-event.ts`, `packages/relkit/src/inspector-api/event-actions-lookup.ts`, `packages/relkit/src/inspector-api/event-actions.ts`, `packages/testing/src/event-controls.types.ts`, and 7 more
  - integrations: `integrations/packages/postgres/src/events-envelope.ts`, `integrations/packages/postgres/src/outbox.ts`, `integrations/packages/postgres/src/outbox.types.ts`, `integrations/packages/postgres/src/runtime/events-provider.ts`, `integrations/packages/postgres/src/runtime/events-provider.types.ts`, and 2 more
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/domain-apis.md`, `templates/default/v1/api/.agents/skills/relkit/references/domain-apis.md`, `templates/default/v1/fullstack/.agents/skills/relkit/references/domain-apis.md`, `templates/default/v1/minimal/.agents/skills/relkit/references/domain-apis.md`, `templates/default/v1/tasks/.agents/skills/relkit/references/domain-apis.md`
  - examples: `examples/schema-libraries/src/services/orders/events/order-placed.event.ts`
  - docs: `.agents/skills/relkit/references/domain-apis.md`, `apps/docs/content/blog/introducing-relkit.mdx`, `apps/docs/content/docs/api/events.mdx`, `apps/docs/content/docs/api/events/asserteventdescriptor.mdx`, `apps/docs/content/docs/api/events/bindfunctionevents.mdx`, and 54 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `apps/docs/tests/hero-snippet-behavior.test.ts`, `integrations/packages/postgres/tests/database-outbox.test.ts`, `packages/cli/tests/compiler/declared-dependency-edges.test.ts`, `packages/testing/tests/compatibility/events.test.ts`, and 49 more
- `relkit/events/effect`
  - docs: `apps/docs/content/docs/api/events.mdx`, `apps/docs/content/docs/api/events/asserteventdescriptoreffect.mdx`, `apps/docs/content/docs/api/events/assertoptionaltexteffect.mdx`, `apps/docs/content/docs/api/events/assertversioneffect.mdx`, `apps/docs/content/docs/api/events/bindfunctioneventseffect.mdx`, and 35 more
- `relkit/functions`
  - generated: `packages/cli/src/compiler/context-registry.ts`, `packages/cli/src/scaffolding/render-domain-sources.ts`
  - packages: `packages/cli/editor-compatibility.test.ts`, `packages/cli/route-path-input.test.ts`, `packages/relkit/src/functions/define-error.ts`, `packages/relkit/src/functions/define-function.ts`, `packages/relkit/src/routes/define-route.ts`, and 4 more
  - integrations: `integrations/packages/langchain/src/define-agent.types.ts`, `integrations/packages/langchain/src/define-graph.types.ts`, `integrations/packages/langchain/src/graph-compile.ts`, `integrations/packages/langchain/src/graph-definition.ts`, `integrations/packages/langchain/src/graph-workflow.ts`
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/agent-apis.md`, `templates/default/v1/agent/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/agent/.agents/skills/relkit/references/domain-apis.md`, `templates/default/v1/agent/src/services/hello/functions/hello.function.ts`, `templates/default/v1/api/.agents/skills/relkit/references/agent-apis.md`, and 18 more
  - examples: `examples/auth/src/services/account/functions/session.function.ts`, `examples/commerce/src/services/account/functions/account-session.function.ts`, `examples/commerce/src/services/announcements/functions/get-announcements.function.ts`, `examples/commerce/src/services/announcements/functions/post-announcement.function.ts`, `examples/commerce/src/services/assets/functions/upload-assets.function.ts`, and 25 more
  - docs: `.agents/skills/relkit/references/agent-apis.md`, `.agents/skills/relkit/references/data-apis.md`, `.agents/skills/relkit/references/domain-apis.md`, `apps/docs/content/blog/introducing-relkit.mdx`, `apps/docs/content/docs/api/app/jobref.mdx`, and 190 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `apps/docs/tests/hero-snippet-behavior.test.ts`, `integrations/packages/langchain/tests/graph-runtime-flow.test.ts`, `integrations/packages/langchain/tests/graph-runtime-nesting.test.ts`, `integrations/packages/langchain/tests/observability.test.ts`, and 143 more
- `relkit/functions/descriptor-factory`
  - tests: `scripts/first-party-exports.ts`
- `relkit/graph`
  - generated: `packages/cli/src/commands/build-server-imports.ts`
  - packages: `packages/cli/build-prepared-manifest.test.ts`, `packages/cli/src/client-generator/generate-agent-contract-fragments.types.ts`, `packages/cli/src/client-generator/generate-agent-contract-types.types.ts`, `packages/cli/src/client-generator/generate-agent-contract-validation.types.ts`, `packages/cli/src/client-generator/generate-agent-procedures.types.ts`, and 48 more
  - docs: `apps/docs/content/docs/api/cli/graph.mdx`
  - tests: `packages/cli/tests/client-generator/agent-registry.test.ts`, `packages/cli/tests/client-generator/fixtures/generator-graphs.ts`, `packages/cli/tests/client-generator/job-edge-cases.test.ts`, `packages/cli/tests/client-generator/job-operations.test.ts`, `packages/cli/tests/client-generator/job-registry.test.ts`, and 66 more
- `relkit/inspector-api`
  - generated: `packages/cli/src/commands/build-server-deferred-inspector.ts`, `packages/cli/src/commands/build-server-inspector-runtime.ts`, `packages/cli/src/commands/build-server-jobs-administration.ts`
  - packages: `packages/cli/src/commands/mcp-tools.ts`, `packages/inspector/src/backend-history.ts`, `packages/inspector/src/tool-backend.ts`, `packages/relkit/src/inspector-api/controls.service.ts`, `packages/relkit/src/inspector-api/jobs/native.service.ts`, and 3 more
  - docs: `apps/docs/content/docs/changelog/v0-9-1.mdx`, `apps/docs/content/docs/errors/relkit-inspector-action-failed.mdx`, `apps/docs/content/docs/errors/relkit-inspector-action-generation-unavailable.mdx`, `apps/docs/content/docs/errors/relkit-inspector-action-not-found.mdx`, `apps/docs/content/docs/errors/relkit-inspector-action-protocol-mismatch.mdx`, and 34 more
  - tests: `apps/docs/scripts/generate-inspector-api.ts`, `apps/docs/tests/inspector-api-reference.test.ts`, `packages/cli/tests/production-artifacts.test.ts`, `scripts/boundary-imports.ts`, `scripts/maturity-features.ts`, and 3 more
- `relkit/inspector-api/connection`
  - packages: `packages/cli/src/commands/dev-capture.service.ts`, `packages/cli/src/commands/dev-capture.types.ts`, `packages/cli/src/commands/dev-inspection-forward.ts`, `packages/cli/src/commands/dev-inspector-support.service.ts`, `packages/cli/src/commands/dev-session.types.ts`, and 27 more
  - tests: `apps/docs/tests/inspector-api-reference.test.ts`, `packages/cli/tests/services/dev-capture.test.ts`, `packages/inspector/scripts/workspace-ui-dev.ts`, `packages/inspector/tests/application-identity.test.ts`, `packages/inspector/tests/backend.test.ts`, and 22 more
- `relkit/host`
  - generated: `packages/cli/src/commands/build-server-application.ts`, `packages/cli/src/commands/build-server-imports.ts`, `packages/cli/src/compiler/generate-manifest-format.ts`, `packages/cli/src/compiler/runtime-integration-imports.ts`
  - packages: `packages/cli/build-prepared-manifest.test.ts`, `packages/cli/src/compiler/discovery/evaluator-warm-child.ts`, `packages/cli/src/dev-reload/reload-swap.ts`, `packages/relkit/src/app/dev-handler-table.types.ts`, `packages/relkit/src/realtime/index.ts`, and 1 more
  - docs: `apps/docs/content/docs/changelog/v0-10.mdx`, `apps/docs/content/docs/changelog/v0-9-0.mdx`, `apps/docs/content/docs/changelog/v0-9-1-part-2.mdx`, `apps/docs/content/guides/upgrade/relkit-0-10.mdx`
  - tests: `packages/cli/tests/compiler/selected-dependencies.test.ts`, `packages/cli/tests/upstream-range.test.ts`, `packages/testing/tests/application/clients-by-name.test.ts`, `scripts/first-party-exports.ts`, `tests/compiler/commerce-example-artifacts.ts`, and 8 more
- `relkit/invocation`
  - generated: `packages/cli/src/commands/build-server-imports.ts`
  - packages: `packages/better-auth/src/index.ts`, `packages/better-auth/src/native-call.ts`, `packages/client/src/server.ts`, `packages/testing/src/application-database-services.ts`, `packages/testing/src/events-conformance.ts`, and 1 more
  - integrations: `integrations/packages/langchain/src/agent-invocation.ts`, `integrations/packages/langchain/src/define-graph.ts`, `integrations/packages/langchain/src/graph-runtime-execution.ts`, `integrations/packages/langchain/src/graph-runtime.ts`, `integrations/packages/langchain/src/runtime-invoke.ts`, and 15 more
  - docs: `apps/docs/content/docs/api/integrations/langchain/agentcontentsink.mdx`, `apps/docs/content/docs/errors/relkit-cancelled.mdx`, `apps/docs/content/docs/errors/relkit-dependency-not-configured.mdx`, `apps/docs/content/docs/errors/relkit-descriptor-identity-conflict.mdx`, `apps/docs/content/docs/errors/relkit-input-validation.mdx`, and 14 more
  - tests: `integrations/packages/langchain/tests/define-agent-effect.test.ts`, `integrations/packages/langchain/tests/define-graph-effect.test.ts`, `integrations/packages/langchain/tests/observability.test.ts`, `integrations/packages/langchain/tests/runtime-events.test.ts`, `integrations/packages/langchain/tests/runtime-model-resolution.test.ts`, and 15 more
- `relkit/jobs`
  - generated: `packages/cli/src/commands/build-server-application.ts`, `packages/cli/src/scaffolding/render-job-sources.ts`
  - packages: `packages/relkit/src/jobs/define-job-value.ts`, `packages/relkit/src/jobs/define-job.ts`, `packages/relkit/src/jobs/define-task.ts`, `packages/testing/src/events-runtime-open.ts`, `packages/testing/src/events.types.ts`
  - integrations: `integrations/packages/inngest/held-trigger.test.ts`, `integrations/packages/inngest/src/index.ts`, `integrations/packages/inngest/src/runtime/index.ts`, `integrations/packages/inngest/src/runtime/policy.ts`, `integrations/packages/inngest/src/runtime/support.ts`, and 11 more
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/jobs-apis.md`, `templates/default/v1/api/.agents/skills/relkit/references/jobs-apis.md`, `templates/default/v1/fullstack/.agents/skills/relkit/references/jobs-apis.md`, `templates/default/v1/minimal/.agents/skills/relkit/references/jobs-apis.md`, `templates/default/v1/tasks/.agents/skills/relkit/references/jobs-apis.md`, and 1 more
  - examples: `examples/commerce/src/services/orders/jobs/cleanup-orders.job.ts`, `examples/commerce/src/services/orders/jobs/export-orders.job.ts`
  - docs: `.agents/skills/relkit/references/jobs-apis.md`, `apps/docs/content/blog/introducing-relkit.mdx`, `apps/docs/content/docs/api/app/job_name_max_length.mdx`, `apps/docs/content/docs/api/app/jobaccessgrant.mdx`, `apps/docs/content/docs/api/app/jobaccessrequest.mdx`, and 451 more
  - tests: `apps/docs/scripts/api-symbol-page.ts`, `apps/docs/scripts/build-llms.ts`, `apps/docs/scripts/documentation-catalog.ts`, `apps/docs/tests/hero-snippet-behavior.test.ts`, `packages/cli/tests/check-task-options.test.ts`, and 52 more
- `relkit/jobs/adapter`
  - packages: `packages/testing/src/jobs-conformance.ts`, `packages/testing/src/jobs-conformance.types.ts`, `packages/testing/src/native-jobs-observe.ts`, `packages/testing/src/native-jobs.types.ts`, `packages/testing/src/test-jobs-adapter-controls.ts`, and 5 more
  - integrations: `integrations/packages/inngest/src/runtime/index.ts`, `integrations/packages/inngest/src/runtime/observe.ts`, `integrations/packages/inngest/src/runtime/realtime.ts`, `integrations/packages/inngest/src/runtime/run-controls.ts`, `integrations/packages/inngest/src/runtime/run-operations.ts`, and 26 more
  - docs: `apps/docs/content/docs/api/integrations/trigger/triggerworkerregistrationoptions.mdx`, `apps/docs/content/docs/api/jobs.mdx`, `apps/docs/content/docs/api/jobs/assertadaptermethods.mdx`, `apps/docs/content/docs/api/jobs/assertjobsadapterruntime.mdx`, `apps/docs/content/docs/api/jobs/assertjobsadapterruntimeeffect.mdx`, and 34 more
  - tests: `integrations/packages/postgres/tests/database-jobs.test.ts`, `integrations/packages/postgres/tests/jobs-conformance.test.ts`, `integrations/packages/postgres/tests/jobs-fixtures.ts`, `packages/testing/tests/compatibility/test-jobs-adapter.test.ts`, `packages/testing/tests/jobs/native-jobs.test.ts`, and 1 more
- `relkit/jobs/server`
  - docs: `apps/docs/content/docs/api/jobs.mdx`, `apps/docs/content/docs/api/jobs/jobsmanifestreader.mdx`, `apps/docs/content/docs/api/jobs/jobsmanifestreaderlive.mdx`, `apps/docs/content/docs/api/jobs/jobsservererror.mdx`, `apps/docs/content/docs/api/jobs/runresultoptions.mdx`, and 5 more
  - tests: `tests/types/jobs-names.test-d.ts`
- `relkit/observability`
  - generated: `packages/cli/src/commands/build-server-imports.ts`
  - packages: `packages/cli/specialized-logging.test.ts`, `packages/cli/src/commands/dev-capture.service.ts`, `packages/cli/src/commands/dev-capture.types.ts`, `packages/cli/src/commands/dev-command-session.types.ts`, `packages/cli/src/commands/dev-command-support.ts`, and 48 more
  - integrations: `integrations/packages/otlp/database-telemetry.test.ts`, `integrations/packages/otlp/metrics-spike.test.ts`, `integrations/packages/otlp/otlp.test.ts`, `integrations/packages/otlp/src/runtime/exporter-support.ts`, `integrations/packages/otlp/src/runtime/exporter.ts`, and 2 more
  - docs: `apps/docs/content/docs/changelog/v0-9-1-part-2.mdx`, `apps/docs/content/docs/errors/relkit-early-telemetry-overflow.mdx`, `apps/docs/content/docs/errors/relkit-observability-query-invalid.mdx`, `apps/docs/content/docs/errors/relkit-observability-query-protocol-mismatch.mdx`, `apps/docs/content/docs/errors/relkit-observability-stream-closed.mdx`, and 4 more
  - tests: `integrations/packages/sentry/tests/conformance/sentry-conformance.mjs`, `packages/cli/tests/services/dev-capture-context-bun.test.ts`, `packages/cli/tests/services/dev-capture-producer-bun.test.ts`, `packages/cli/tests/supervisor/compatibility/observability.test.ts`, `packages/cli/tests/supervisor/observability/service.test.ts`, and 36 more
- `relkit/observability/early`
  - packages: `packages/relkit/src/inspector-api/connection/capture-collection.ts`, `packages/relkit/src/inspector-api/connection/capture.service.ts`, `packages/relkit/src/inspector-api/connection/replay-record.ts`
- `relkit/observability/query`
  - packages: `packages/inspector/src/backend-history.ts`, `packages/inspector/src/observability-local/local/duckdb-query-detail.ts`, `packages/inspector/src/observability-local/local/duckdb-query-filters.ts`, `packages/inspector/src/observability-local/local/duckdb-query-list.ts`, `packages/inspector/src/observability-local/local/duckdb-query-plan.ts`
  - tests: `packages/relkit/tests/inspector-api/compatibility/history-filters.test.ts`, `scripts/first-party-exports.ts`
- `relkit/observability/local`
  - tests: `packages/inspector/tests/observability-local/local.test.ts`
- `relkit/observability/local/protocol`
  - packages: `packages/inspector/src/history-native.service.ts`, `packages/inspector/src/history-reply.ts`
  - tests: `tests/inspector/fixture-backend.ts`
- `relkit/observability/local/queue`
- `relkit/observability/local/record`
  - packages: `packages/inspector/src/collection.schemas.ts`, `packages/inspector/src/collector-refusal.ts`, `packages/inspector/src/observability-local/index.ts`, `packages/inspector/src/observability-local/local/duckdb-batch-insert.ts`, `packages/inspector/src/observability-local/local/duckdb-batch-prepare.ts`, and 19 more
  - tests: `packages/inspector/tests/history-revisions-bun.test.ts`, `packages/inspector/tests/observability-local/duckdb-batch-native.test.ts`, `packages/inspector/tests/observability-local/duckdb-batch.test.ts`, `packages/inspector/tests/observability-local/duckdb-well-formed.test.ts`, `packages/inspector/tests/observability-local/duckdb-worker-sigterm.test.ts`, and 7 more
- `relkit/observability/local/worker-contract`
  - packages: `packages/inspector/src/collector-refusal.ts`, `packages/inspector/src/history-native.service.ts`, `packages/inspector/src/history-native.types.ts`, `packages/inspector/src/history-reply.ts`, `packages/inspector/src/history.service.ts`, and 7 more
  - tests: `packages/inspector/tests/history-domain.test.ts`, `packages/inspector/tests/history-protocol.test.ts`, `packages/inspector/tests/observability-local/worker-client-effect.test.ts`, `packages/inspector/tests/service-observation.test.ts`, `packages/inspector/tests/tool-history-loss.test.ts`, and 1 more
- `relkit/observability/telemetry`
  - integrations: `integrations/packages/otlp/src/otlp.ts`, `integrations/packages/sentry/src/sentry.ts`
  - tests: `scripts/boundary-imports.ts`, `scripts/check-boundaries.ts`
- `relkit/openapi`
  - packages: `packages/better-auth/src/openapi-responses.ts`, `packages/cli/src/compiler/compatibility.ts`, `packages/cli/src/compiler/normalize-output.ts`, `packages/cli/src/compiler/normalize-output.types.ts`
  - docs: `apps/docs/content/docs/changelog/v0-9-1.mdx`
  - tests: `scripts/maturity-features.ts`, `tests/integration/commerce-example-consistency.test.ts`, `tests/integration/http/commerce-http-contracts.ts`, `tests/integration/http/contracts.test.ts`, `tests/integration/http/service-contract.test.ts`
- `relkit/pdfs`
  - generated: `packages/cli/src/compiler/template-checks.ts`, `packages/cli/src/scaffolding/render-template-sources.ts`
  - packages: `packages/relkit/src/diagnostics/codes/pdfs.ts`, `packages/relkit/src/pdfs/components.ts`
  - examples: `examples/commerce/src/services/orders/pdfs/invoice.pdf.ts`, `examples/commerce/src/templates/pdfs/invoice.tsx`
  - docs: `apps/docs/content/docs/api/pdfs.mdx`, `apps/docs/content/docs/api/pdfs/definepdf.mdx`, `apps/docs/content/docs/api/pdfs/definepdfoptions.mdx`, `apps/docs/content/docs/api/pdfs/pagenumber.mdx`, `apps/docs/content/docs/api/pdfs/pdfbinding.mdx`, and 27 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `packages/cli/tests/check-pdfs.test.ts`, `packages/cli/tests/pdf-build-start.test.ts`, `packages/cli/tests/template-project.ts`, `scripts/boundary-areas.ts`, and 9 more
- `relkit/pdfs/runtime`
  - generated: `packages/cli/src/commands/build-server-pdfs.ts`
  - packages: `packages/cli/src/commands/build-pdf-files.ts`, `packages/cli/src/commands/build-production-dependencies.ts`, `packages/cli/src/commands/check-pdf-engine.ts`, `packages/relkit/src/pdfs/runtime.ts`, `packages/testing/src/application-pdfs.ts`
  - docs: `apps/docs/content/docs/api/pdfs.mdx`, `apps/docs/content/docs/api/pdfs/createpdfbindings.mdx`, `apps/docs/content/docs/api/pdfs/createpdfclient.mdx`, `apps/docs/content/docs/api/pdfs/default_pdf_font.mdx`, `apps/docs/content/docs/api/pdfs/ensurepdfengine.mdx`, and 15 more
- `relkit/provider`
  - integrations: `integrations/packages/ai-sdk/src/model-profile-runtime.ts`, `integrations/packages/ai-sdk/src/model-profile.ts`, `integrations/packages/inngest/src/index.ts`, `integrations/packages/inngest/src/runtime/index.ts`, `integrations/packages/langchain/src/model-profile-runtime.ts`, and 27 more
  - templates: `templates/email-provider-starter/src/index.ts`, `templates/email-provider-starter/src/runtime.ts`, `templates/provider-starter/src/index.ts`, `templates/provider-starter/src/runtime.ts`
  - docs: `apps/docs/content/docs/api/provider.mdx`, `apps/docs/content/docs/api/provider/bindingvalueref.mdx`, `apps/docs/content/docs/api/provider/bindingvaluetype.mdx`, `apps/docs/content/docs/api/provider/createbindingvalueref.mdx`, `apps/docs/content/docs/api/provider/createbindingvaluerefeffect.mdx`, and 83 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `packages/cli/tests/compiler/email-registry.test.ts`, `scripts/maturity-features.ts`, `tests/compiler/connection-selection.test.ts`, `tests/compiler/email-selection.test.ts`, and 13 more
- `relkit/provider/dependencies`
  - packages: `packages/better-auth/src/dependencies.ts`, `packages/cli/build-support-fixture.ts`, `packages/cli/src/commands/build-module-links.ts`, `packages/cli/src/commands/build-production-dependencies.ts`, `packages/cli/src/commands/build-support.ts`, and 6 more
  - tests: `packages/cli/tests/build-runtime-owner-bun.test.ts`, `packages/cli/tests/commands/check-service-dependencies.test.ts`, `packages/cli/tests/dependency-preflight.fixture.ts`, `packages/cli/tests/production-cohort-docs.test.ts`, `packages/cli/tests/production-dependencies.test.ts`, and 5 more
- `relkit/providers-local`
  - packages: `packages/testing/src/buckets-conformance.ts`, `packages/testing/src/cache-conformance.ts`, `packages/testing/src/conformance.ts`, `packages/testing/src/event-controls.types.ts`, `packages/testing/src/events-runtime-controls.ts`, and 8 more
  - integrations: `integrations/packages/postgres/src/runtime/events-provider.ts`, `integrations/packages/postgres/src/runtime/events-store.ts`, `integrations/packages/redis/src/runtime/agent-state-commit.ts`, `integrations/packages/redis/src/runtime/agent-state-layout.ts`, `integrations/packages/redis/src/runtime/agent-state-migration.ts`, and 7 more
  - docs: `apps/docs/content/docs/api/providers-local.mdx`, `apps/docs/content/docs/api/providers-local/agent_state_unloaded.mdx`, `apps/docs/content/docs/api/providers-local/agentstatestore.mdx`, `apps/docs/content/docs/api/providers-local/agentstateunloaded.mdx`, `apps/docs/content/docs/api/providers-local/applyretry.mdx`, and 264 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `integrations/packages/redis/tests/conformance/redis-agent-state-layout-checks.mjs`, `integrations/packages/redis/tests/conformance/redis-realtime-layout-checks.mjs`, `integrations/packages/redis/tests/load/agent-state-workload.mjs`, `packages/testing/tests/conformance/local-durable.test.ts`, and 32 more
- `relkit/realtime`
  - packages: `packages/client/src/react/index.ts`, `packages/client/src/react/realtime-hook.types.ts`, `packages/client/src/react/realtime-manager.types.ts`, `packages/relkit/src/realtime/channel.ts`
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/realtime-apis.md`, `templates/default/v1/api/.agents/skills/relkit/references/realtime-apis.md`, `templates/default/v1/fullstack/.agents/skills/relkit/references/realtime-apis.md`, `templates/default/v1/minimal/.agents/skills/relkit/references/realtime-apis.md`, `templates/default/v1/tasks/.agents/skills/relkit/references/realtime-apis.md`
  - examples: `examples/commerce/src/services/announcements/channels/announcements.channel.ts`, `examples/commerce/src/services/orders/channels/order-updates.channel.ts`
  - docs: `.agents/skills/relkit/references/realtime-apis.md`, `apps/docs/content/blog/introducing-relkit.mdx`, `apps/docs/content/docs/api/realtime.mdx`, `apps/docs/content/docs/api/realtime/channelcheckpoint.mdx`, `apps/docs/content/docs/api/realtime/channelclientpolicy.mdx`, and 22 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `integrations/packages/redis/tests/conformance/redis-conformance.mjs`, `packages/cli/tests/compiler/declared-dependency-edges.test.ts`, `packages/cli/tests/migration/codemods/event-keys.test.ts`, `packages/client/tests/realtime/session-fixture.ts`, and 42 more
- `relkit/realtime/operation-id`
  - packages: `packages/testing/src/realtime-conformance.ts`
  - docs: `apps/docs/content/docs/api/realtime.mdx`, `apps/docs/content/docs/api/realtime/createoperationid.mdx`, `apps/docs/content/docs/api/realtime/operationiderror.mdx`, `apps/docs/content/docs/api/realtime/parseoperationid.mdx`, `apps/docs/content/docs/changelog/v0-10.mdx`, and 2 more
  - tests: `integrations/packages/redis/tests/conformance/redis-agent-state-fixtures.mjs`, `integrations/packages/redis/tests/load/agent-state-runs.mjs`, `integrations/packages/redis/tests/load/agent-state-workload.mjs`, `integrations/packages/redis/tests/load/realtime-workload.mjs`, `packages/client/tests/compatibility/wire.test.ts`
- `relkit/realtime/provider`
  - packages: `packages/relkit/src/realtime/index.ts`, `packages/testing/src/application-realtime.ts`, `packages/testing/src/realtime-conformance-presence.ts`, `packages/testing/src/realtime-conformance-recovery.ts`, `packages/testing/src/realtime-conformance-support.ts`, and 2 more
  - integrations: `integrations/packages/redis/src/runtime/realtime-events.ts`, `integrations/packages/redis/src/runtime/realtime-presence.ts`, `integrations/packages/redis/src/runtime/realtime-provider.ts`
  - docs: `apps/docs/content/docs/api/realtime.mdx`, `apps/docs/content/docs/api/realtime/acquirepresencelease.mdx`, `apps/docs/content/docs/api/realtime/appendchannelevent.mdx`, `apps/docs/content/docs/api/realtime/appendreceiptlookup.mdx`, `apps/docs/content/docs/api/realtime/channelcheckpoint.mdx`, and 18 more
  - tests: `tests/e2e/commerce-agent-settings.ts`, `tests/runtime-rpc/runtime-hono/realtime-access.fixture.ts`, `tests/runtime-rpc/runtime-hono/realtime-limits.test.ts`
- `relkit/routes`
  - generated: `packages/cli/src/compiler/route-module-checks.ts`, `packages/cli/src/compiler/route-source-checks.ts`, `packages/cli/src/scaffolding/render-route-sources.ts`
  - packages: `packages/better-auth/src/declaration.types.ts`, `packages/cli/editor-compatibility.test.ts`, `packages/cli/route-module-check.test.ts`, `packages/cli/route-path-input.test.ts`, `packages/cli/src/compiler/check-probes/probe-builder.ts`, and 6 more
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/data-apis.md`, `templates/default/v1/agent/.agents/skills/relkit/references/http-apis.md`, `templates/default/v1/agent/.agents/skills/relkit/references/streaming-apis.md`, `templates/default/v1/agent/src/routes/hello/route.ts`, `templates/default/v1/api/.agents/skills/relkit/references/data-apis.md`, and 17 more
  - examples: `examples/auth/src/routes/account/profile/route.ts`, `examples/auth/src/routes/session/route.ts`, `examples/commerce/src/routes/account/profile/route.ts`, `examples/commerce/src/routes/announcements/route.ts`, `examples/commerce/src/routes/database/users/route.ts`, and 18 more
  - docs: `.agents/skills/relkit/references/data-apis.md`, `.agents/skills/relkit/references/http-apis.md`, `.agents/skills/relkit/references/streaming-apis.md`, `apps/docs/content/blog/introducing-relkit.mdx`, `apps/docs/content/docs/api/routes.mdx`, and 146 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `apps/docs/tests/hero-snippet-behavior.test.ts`, `packages/cli/tests/compiler/discovery/syntax-effects.test.ts`, `packages/cli/tests/migration/codemods/references-by-name.test.ts`, `packages/cli/tests/migration/codemods/route-map.test.ts`, and 89 more
- `relkit/runtime`
  - generated: `packages/cli/src/runtime/index.ts`
  - packages: `packages/cli/src/commands/build-bundle-esbuild.ts`, `packages/cli/src/commands/build-bundle-process.ts`, `packages/cli/src/commands/build-server-imports.ts`, `packages/cli/src/commands/build-server.types.ts`, `packages/cli/src/commands/build-support.ts`, and 26 more
  - integrations: `integrations/packages/redis/src/runtime/client.ts`
  - docs: `apps/docs/content/docs/changelog/v0-9-0.mdx`, `apps/docs/content/docs/changelog/v0-9-1.mdx`, `apps/docs/content/docs/integrations/author-a-provider.mdx`
  - tests: `packages/cli/tests/supervisor/proxy/bodyless.fixture.ts`, `packages/cli/tests/supervisor/proxy/early-response.test.ts`, `packages/cli/tests/supervisor/proxy/front-request.fixture.ts`, `packages/cli/tests/supervisor/proxy/oversize-stream.fixture.ts`, `packages/cli/tests/supervisor/proxy/public-origin-websocket.test.ts`, and 9 more
- `relkit/runtime/bun`
  - packages: `packages/cli/src/migration/code-rules/package-map.ts`, `packages/relkit/src/database/activate-database.types.ts`, `packages/relkit/src/runtime/index.ts`
  - docs: `apps/docs/content/docs/api/database/databaseactivationoptions.mdx`, `apps/docs/content/docs/changelog/v0-9-0.mdx`, `apps/docs/content/guides/upgrade/relkit-0-9.mdx`
  - tests: `packages/cli/tests/build-runtime.test.ts`, `packages/cli/tests/migration/codemods/package-imports.test.ts`, `tests/runtime-rpc/runtime-hono/realtime-abort.bun.test.ts`, `tests/runtime-rpc/runtime-hono/realtime-session-guard.bun.test.ts`
- `relkit/runtime/bun/sqlite`
  - packages: `packages/testing/src/test-database.ts`
  - integrations: `integrations/packages/inngest/held-trigger.test.ts`, `integrations/packages/otlp/database-telemetry.test.ts`, `integrations/packages/trigger/held-trigger.test.ts`
  - examples: `examples/data-model/tests/data-model.test.ts`
  - docs: `apps/docs/content/docs/changelog/v0-13-0-part-2.mdx`, `apps/docs/content/docs/changelog/v0-13-0.mdx`, `apps/docs/content/guides/upgrade/relkit-0-13.mdx`
  - tests: `packages/better-auth/tests/relkit-database.test.ts`, `packages/cli/tests/auth/auth-entities.test.ts`, `packages/relkit/tests/database/conformance/labs-conformance.ts`, `packages/relkit/tests/database/conformance/views-conformance.ts`, `scripts/orm-declarations.ts`, and 2 more
- `relkit/runtime/node`
  - packages: `packages/relkit/src/database/activate-database.types.ts`, `packages/relkit/src/runtime/index.ts`, `packages/testing/src/http-listener-node.ts`, `packages/testing/src/runtime-conformance.ts`, `packages/testing/src/runtime-conformance.types.ts`
  - docs: `apps/docs/content/docs/api/database/databaseactivationoptions.mdx`, `apps/docs/content/docs/api/testing/createruntimeconformanceharness.mdx`, `apps/docs/content/docs/api/testing/runtimeconformanceoptions.mdx`, `apps/docs/content/docs/changelog/v0-9-0.mdx`
  - tests: `packages/cli/tests/build-runtime.test.ts`, `packages/cli/tests/supervisor/proxy/early-response.test.ts`, `packages/cli/tests/supervisor/proxy/public-origin-websocket.test.ts`, `packages/cli/tests/supervisor/proxy/public-origin.test.ts`, `tests/runtime-rpc/runtime-hono/realtime-abort.test.ts`, and 1 more
- `relkit/runtime/node/sqlite`
  - packages: `packages/testing/src/test-database.ts`
  - examples: `examples/data-model/tests/data-model.test.ts`
  - docs: `apps/docs/content/docs/changelog/v0-13-0-part-2.mdx`, `apps/docs/content/docs/changelog/v0-13-0.mdx`, `apps/docs/content/guides/upgrade/relkit-0-13.mdx`
  - tests: `packages/relkit/tests/database/conformance/labs-conformance.ts`, `packages/relkit/tests/database/conformance/views-conformance.ts`, `scripts/orm-declarations.ts`
- `relkit/runtime-effect`
  - generated: `packages/cli/src/commands/build-server-imports.ts`
  - packages: `packages/cli/dev-logging.test.ts`, `packages/cli/specialized-logging.test.ts`, `packages/cli/src/cli-cleanup-presentation.ts`, `packages/cli/src/cli-logger.ts`, `packages/cli/src/commands/dev-activation.ts`, and 42 more
  - docs: `apps/docs/content/docs/api/testing/testbucketfakeoptions.mdx`, `apps/docs/content/docs/api/testing/testcachefakeoptions.mdx`, `apps/docs/content/docs/api/testing/testeventoptions.mdx`, `apps/docs/content/docs/api/testing/testfakesoptions.mdx`, `apps/docs/content/docs/api/testing/testhttpclientoptions.mdx`, and 1 more
  - tests: `packages/cli/tests/commands/dev-log-format.test.ts`, `packages/cli/tests/read-services/domain.test.ts`, `packages/cli/tests/services/dev-capture-context-bun.test.ts`, `packages/relkit/tests/inspector-api/query/owner-observation.test.ts`, `packages/testing/tests/storage/storage.test.ts`, and 6 more
- `relkit/runtime-effect/logger`
  - packages: `packages/cli/src/cli-runtime.ts`, `packages/cli/src/supervisor/candidate.ts`, `packages/cli/src/supervisor/candidate.types.ts`, `packages/cli/src/supervisor/drain-state.ts`, `packages/cli/src/supervisor/drain.ts`, and 11 more
  - tests: `packages/cli/tests/supervisor/activation/service.test.ts`, `packages/cli/tests/supervisor/candidate/service.test.ts`, `packages/cli/tests/supervisor/compatibility/proxy.test.ts`, `packages/cli/tests/supervisor/drain/service.test.ts`, `packages/cli/tests/supervisor/observability/service.test.ts`, and 3 more
- `relkit/runtime-hono`
  - packages: `packages/inspector/src/application-identity.ts`, `packages/testing/src/application-access.ts`, `packages/testing/src/application-service-auth.ts`, `packages/testing/src/application-services.types.ts`
  - docs: `apps/docs/content/docs/errors/relkit-graph-manifest-mismatch.mdx`, `apps/docs/content/docs/errors/relkit-inspector-not-found.mdx`, `apps/docs/content/docs/errors/relkit-inspector-runtime-unavailable.mdx`, `apps/docs/content/docs/errors/relkit-inspector-unauthorized.mdx`, `apps/docs/content/docs/errors/relkit-job-access-denied.mdx`, and 19 more
  - tests: `apps/docs/scripts/installation-workflow-transports.ts`, `packages/cli/tests/commands/build-server-trusted-service.test.ts`, `packages/cli/tests/supervisor/proxy/oversize-stream.fixture.ts`, `packages/cli/tests/supervisor/proxy/oversize.bun.test.ts`, `packages/inspector/tests/application-identity.test.ts`, and 44 more
- `relkit/runtime-hono/ag-ui`
  - generated: `packages/cli/src/commands/build-bundle-process.ts`
  - packages: `packages/relkit/src/runtime-hono/selected-transports.service.ts`
  - tests: `packages/cli/tests/build-runtime-owner-bun.test.ts`
- `relkit/runtime-hono/prepared`
  - generated: `packages/cli/src/commands/build-server-imports.ts`
  - packages: `packages/cli/src/commands/build-bundle-process.ts`, `packages/cli/src/commands/build-production-dependencies.ts`, `packages/cli/src/commands/build-stage-cohort.ts`
  - tests: `packages/cli/tests/build-runtime-owner-bun.test.ts`, `packages/cli/tests/supervisor/proxy/oversize-stream.fixture.ts`, `packages/cli/tests/supervisor/proxy/oversize.bun.test.ts`, `scripts/first-party-exports.ts`
- `relkit/runtime-hono/mcp`
  - generated: `packages/cli/src/commands/build-bundle-process.ts`
  - packages: `packages/relkit/src/runtime-hono/selected-transports.service.ts`
  - tests: `packages/cli/tests/build-runtime-owner-bun.test.ts`
- `relkit/runtime-hono/scalar`
  - generated: `packages/cli/src/commands/build-bundle-process.ts`
  - packages: `packages/relkit/src/runtime-hono/selected-transports.service.ts`
  - tests: `packages/cli/tests/build-runtime-owner-bun.test.ts`
- `relkit/schema`
  - generated: `packages/cli/src/scaffolding/render-ai-sources.ts`, `packages/cli/src/scaffolding/render-domain-sources.ts`, `packages/cli/src/scaffolding/render-job-sources.ts`, `packages/cli/src/scaffolding/render-resource-sources.ts`, `packages/cli/src/scaffolding/render-route-sources.ts`, and 1 more
  - packages: `packages/cli/editor-compatibility.test.ts`, `packages/cli/route-path-input.test.ts`, `packages/cli/src/compiler/discovery/evaluator-snapshot-schema.ts`, `packages/cli/src/compiler/normalize-schema-projection.ts`, `packages/cli/src/migration/code-rules/schema-builder.ts`, and 28 more
  - integrations: `integrations/packages/ai-sdk/README.md`, `integrations/packages/ai-sdk/src/adapter.ts`, `integrations/packages/ai-sdk/src/runtime-invoke.types.ts`, `integrations/packages/inngest/held-trigger.test.ts`, `integrations/packages/langchain/README.md`, and 31 more
  - examples: `examples/commerce/src/services/assets/functions/upload-assets.function.ts`, `examples/data-model/src/services/users/functions/list-users.function.ts`
  - docs: `apps/docs/CONTRIBUTING.md`, `apps/docs/content/docs/api/agents/agentclientevents-2.mdx`, `apps/docs/content/docs/api/agents/defineagent.mdx`, `apps/docs/content/docs/api/cache/definecache.mdx`, `apps/docs/content/docs/api/events/defineevent.mdx`, and 96 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `apps/docs/tests/error-pages.test.ts`, `apps/docs/tests/hero-snippet-behavior.test.ts`, `integrations/packages/ai-sdk/tests/model-profile.test.ts`, `integrations/packages/langchain/tests/agent-connection.test.ts`, and 269 more
- `relkit/services`
  - packages: `packages/cli/editor-compatibility.test.ts`, `packages/cli/route-path-input.test.ts`, `packages/cli/src/scaffolding/domain-artifact.ts`, `packages/relkit/src/services/define-service.ts`
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/domain-apis.md`, `templates/default/v1/agent/src/services/hello/service.ts`, `templates/default/v1/api/.agents/skills/relkit/references/domain-apis.md`, `templates/default/v1/api/src/services/echo/service.ts`, `templates/default/v1/api/src/services/hello/service.ts`, and 7 more
  - examples: `examples/auth/src/services/account/service.ts`, `examples/commerce/src/services/account/service.ts`, `examples/commerce/src/services/announcements/service.ts`, `examples/commerce/src/services/assets/service.ts`, `examples/commerce/src/services/navigation/service.ts`, and 6 more
  - docs: `.agents/skills/relkit/references/domain-apis.md`, `apps/docs/content/blog/introducing-relkit.mdx`, `apps/docs/content/docs/api/services.mdx`, `apps/docs/content/docs/api/services/assertservicedescriptor.mdx`, `apps/docs/content/docs/api/services/assertservicedescriptoreffect.mdx`, and 55 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `apps/docs/tests/hero-snippet-behavior.test.ts`, `packages/cli/tests/compiler/application-layout.probe.ts`, `packages/cli/tests/compiler/boundary-analysis.probe.ts`, `packages/cli/tests/compiler/discovery/syntax-effects.test.ts`, and 58 more
- `relkit/tasks`
  - generated: `packages/cli/src/scaffolding/render-job-sources.ts`
  - packages: `packages/relkit/src/jobs/define-job-value.ts`, `packages/relkit/src/jobs/define-task-value.ts`
  - integrations: `integrations/packages/inngest/held-trigger.test.ts`, `integrations/packages/trigger/held-trigger.test.ts`
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/jobs-apis.md`, `templates/default/v1/api/.agents/skills/relkit/references/jobs-apis.md`, `templates/default/v1/fullstack/.agents/skills/relkit/references/jobs-apis.md`, `templates/default/v1/minimal/.agents/skills/relkit/references/jobs-apis.md`, `templates/default/v1/tasks/.agents/skills/relkit/references/jobs-apis.md`, and 1 more
  - examples: `examples/commerce/src/services/orders/tasks/cleanup-orders.task.ts`, `examples/commerce/src/services/orders/tasks/export-orders.task.ts`, `examples/schema-libraries/src/services/orders/tasks/ship-order.task.ts`
  - docs: `.agents/skills/relkit/references/jobs-apis.md`, `apps/docs/content/blog/introducing-relkit.mdx`, `apps/docs/content/docs/api/jobs.mdx`, `apps/docs/content/docs/api/jobs/asserttaskdescriptor.mdx`, `apps/docs/content/docs/api/jobs/definetask.mdx`, and 47 more
  - tests: `apps/docs/tests/hero-snippet-behavior.test.ts`, `packages/cli/tests/check-task-options.test.ts`, `packages/cli/tests/migration/codemods/references-by-name.test.ts`, `packages/cli/tests/migration/codemods/task-job.test.ts`, `packages/cli/tests/rename/rename-references.test.ts`, and 14 more
- `relkit/tools`
  - packages: `packages/cli/src/migration/code-rules/references-by-name-sites.ts`, `packages/relkit/src/tools/define-tool.ts`, `packages/testing/src/agents-conformance-fixture.ts`
  - integrations: `integrations/packages/ai-sdk/src/runtime-invoke.ts`, `integrations/packages/ai-sdk/src/runtime-invoke.types.ts`, `integrations/packages/langchain/src/define-agent-native-tools.ts`, `integrations/packages/langchain/src/define-agent-native.types.ts`, `integrations/packages/langchain/src/runtime-native-tool-build.ts`, and 8 more
  - templates: `templates/default/v1/agent/.agents/skills/relkit/references/agent-apis.md`, `templates/default/v1/agent/tests/fixtures/lookup.tool.ts`, `templates/default/v1/api/.agents/skills/relkit/references/agent-apis.md`, `templates/default/v1/fullstack/.agents/skills/relkit/references/agent-apis.md`, `templates/default/v1/minimal/.agents/skills/relkit/references/agent-apis.md`, and 1 more
  - examples: `examples/commerce/tests/fixtures/cancel-order-with-approval.ts`
  - docs: `.agents/skills/relkit/references/agent-apis.md`, `apps/docs/content/docs/api/functions/functiontoolapprovaldeniederror.mdx`, `apps/docs/content/docs/api/functions/functiontoolapprovalrequirederror.mdx`, `apps/docs/content/docs/api/functions/functiontoolargumentvalidationerror.mdx`, `apps/docs/content/docs/api/functions/functiontooloperationcancellederror.mdx`, and 58 more
  - tests: `apps/docs/scripts/documentation-catalog.ts`, `integrations/packages/langchain/tests/observability.test.ts`, `integrations/packages/langchain/tests/runtime-events.fixture.ts`, `integrations/packages/langchain/tests/runtime-events.test.ts`, `integrations/packages/langchain/tests/runtime-model-resolution.test.ts`, and 24 more

## After tasks 7.2 to 7.4

Rerun on 2026-12-14 after 7.2 added `relkit/agents/adapter`, 7.3 moved the integrations to it and
7.4 marked the deprecated paths. The report above stays the record of 7.1. The rerun lists no path
without an importer: the deprecated shims in `packages/relkit/src/agents/deprecated`, the check
probe and the migrate rule name the per-file paths, and the upgrade guide names the ten unused ones
(docs column). None of those imports a path for use. Rows for the agents paths and the ten unused
paths:

| Path                                         | generated | packages | integrations | templates | examples | docs | tests |
| -------------------------------------------- | --------: | -------: | -----------: | --------: | -------: | ---: | ----: |
| `relkit/agents/adapter`                      |         0 |       20 |           87 |         0 |        0 |    4 |     6 |
| `relkit/agents/client-events`                |         0 |        0 |            0 |         0 |        0 |    6 |     2 |
| `relkit/agents/agent-client`                 |         0 |        1 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/agent-telemetry`              |         0 |        2 |            0 |         0 |        0 |    2 |     3 |
| `relkit/agents/agent-validation`             |         0 |        1 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/agent-validation-schema`      |         0 |        1 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/agent-validation-value`       |         0 |        1 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/approval`                     |         0 |        2 |            0 |         0 |        0 |    2 |     3 |
| `relkit/agents/capture`                      |         0 |        0 |            0 |         0 |        0 |    1 |     3 |
| `relkit/agents/capture-policy`               |         0 |        1 |            0 |         0 |        0 |    2 |     1 |
| `relkit/agents/client-contract-schema.types` |         0 |        1 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/define-agent-error`           |         0 |        1 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/define-agent-limits`          |         0 |        1 |            0 |         0 |        0 |    2 |     1 |
| `relkit/agents/define-agent-support`         |         0 |        1 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/generated-function`           |         0 |        1 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/model-selection`              |         0 |        1 |            0 |         0 |        0 |    0 |     3 |
| `relkit/agents/observability`                |         0 |        1 |            0 |         0 |        0 |    0 |     2 |
| `relkit/agents/runtime-events`               |         0 |        1 |            0 |         0 |        0 |    0 |     1 |
| `relkit/agents/state-control-requests.types` |         0 |        0 |            0 |         0 |        0 |    1 |     1 |
| `relkit/agents/state-provider.types`         |         0 |        0 |            0 |         0 |        0 |    1 |     1 |
| `relkit/agents/state-receipts.types`         |         0 |        0 |            0 |         0 |        0 |    1 |     1 |
| `relkit/agents/state-thread-requests.types`  |         0 |        0 |            0 |         0 |        0 |    1 |     1 |
| `relkit/agents/state.types`                  |         0 |        1 |            0 |         0 |        0 |    0 |     3 |
| `relkit/agents/thread-transition`            |         0 |        0 |            0 |         0 |        0 |    1 |     2 |
| `relkit/config/resolution`                   |         0 |        0 |            0 |         0 |        0 |    1 |     1 |
| `relkit/functions/descriptor-factory`        |         0 |        0 |            0 |         0 |        0 |    1 |     1 |
| `relkit/observability/local`                 |         0 |        0 |            0 |         0 |        0 |    1 |     2 |
| `relkit/observability/local/queue`           |         0 |        0 |            0 |         0 |        0 |    1 |     1 |
