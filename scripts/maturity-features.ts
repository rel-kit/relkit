/** The Core and Labs table: one row per feature, checked and rendered by `scripts/maturity.ts`. */

export type MaturityTier = "core" | "labs";

/** One row of the maturity table. Every workspace package belongs to at least one feature. */
export interface MaturityFeature {
  readonly name: string;
  readonly tier: MaturityTier;
  readonly packages: readonly string[];
  /** Docs routes for the feature; every route of a Labs feature carries `labs: true`. */
  readonly docs: readonly string[];
  readonly note?: string;
}

const core = (
  name: string,
  packages: readonly string[],
  docs: readonly string[],
  note?: string,
): MaturityFeature => ({ name, tier: "core", packages, docs, ...(note ? { note } : {}) });
const labs = (
  name: string,
  packages: readonly string[],
  docs: readonly string[],
): MaturityFeature => ({ name, tier: "labs", packages, docs });

export const MATURITY_FEATURES: readonly MaturityFeature[] = [
  core(
    "Application model and compiler",
    [
      "relkit",
      "@relkit/app",
      "relkit/contracts",
      "relkit/graph",
      "relkit/engine",
      "relkit/invocation",
      "relkit/diagnostics",
      "relkit/provider",
      "relkit/runtime-effect",
    ],
    ["/docs/learn/concepts/application"],
  ),
  core("Functions", ["relkit/functions"], ["/docs/learn/concepts/functions"]),
  core("Services", ["relkit/services"], ["/docs/modules/service"]),
  core(
    "Routes",
    ["relkit/routes", "relkit/runtime-hono", "relkit/runtime"],
    ["/docs/modules/http"],
  ),
  core("Schemas", ["relkit/schema", "relkit/openapi"], ["/docs/learn/concepts/schemas"]),
  core("Env and config", ["relkit/config"], ["/docs/learn/concepts/environment"]),
  core("Events", ["relkit/events"], ["/docs/modules/events"]),
  core(
    "Jobs and schedules with Postgres",
    ["relkit/jobs", "@relkit/postgres"],
    ["/docs/modules/jobs"],
  ),
  core(
    "Postgres durable backend",
    ["@relkit/postgres"],
    ["/docs/modules/jobs/providers/postgres", "/docs/api/integrations/postgres"],
  ),
  core("Cache", ["relkit/cache", "@relkit/redis"], ["/docs/modules/caching"]),
  core("Buckets", ["relkit/buckets", "@relkit/s3"], ["/docs/modules/storage"]),
  core("Database module", ["relkit/database"], ["/docs/modules/database/define"]),
  core("MySQL database", ["@relkit/mysql"], ["/docs/modules/database/mysql"]),
  core("MongoDB database", ["@relkit/mongodb"], ["/docs/modules/database/mongodb"]),
  core("Vector search", ["relkit/database"], ["/docs/modules/database/vector-search"]),
  core("Better Auth", ["@relkit/better-auth"], ["/docs/modules/auth/better-auth"]),
  core(
    "Built-in telemetry",
    ["relkit/observability", "@relkit/inspector"],
    ["/docs/modules/operations/observability"],
  ),
  core("Typed client", ["@relkit/client"], ["/docs/modules/client"]),
  core(
    "Testing",
    ["@relkit/testing", "relkit/providers-local"],
    ["/docs/modules/operations/testing"],
  ),
  core("CLI", ["relkit", "@relkit/cli", "create-relkit"], ["/docs/modules/cli"]),
  core(
    "Inspector",
    ["@relkit/inspector", "relkit/inspector-api"],
    ["/docs/modules/operations/inspector"],
  ),
  core("relkit mcp", ["@relkit/cli"], ["/docs/modules/ai/mcp"]),
  core("Agent declarations and tools", ["relkit/agents", "relkit/tools"], ["/docs/modules/ai"]),
  core("Bun and Node LTS runtimes", [], ["/docs/learn/local-development"]),
  core("Integration catalog", ["create-relkit"], ["/docs/modules/integrations"]),
  core(
    "Provider and adapter contract",
    [
      "relkit/provider",
      "relkit/cache",
      "relkit/buckets",
      "relkit/events",
      "relkit/jobs",
      "relkit/runtime",
      "@relkit/testing",
      "@relkit/cli",
    ],
    ["/docs/modules/integrations/provider-kit", "/docs/modules/integrations/provider-authoring"],
    "The realtime provider contract is Core with Realtime, and the agent adapter contract with the agent adapters",
  ),
  core(
    "Realtime",
    ["relkit/realtime"],
    [
      "/docs/modules/realtime",
      "/docs/modules/realtime/access",
      "/docs/modules/realtime/react",
      "/docs/modules/realtime/presence",
      "/docs/modules/realtime/recovery",
      "/docs/modules/realtime/providers",
      "/docs/api/realtime",
    ],
    "The Redis provider, on Bun and Node",
  ),
  core(
    "Agent adapters (LangChain, DeepAgents and AI SDK)",
    ["relkit/agent-adapters", "@relkit/langchain", "@relkit/ai-sdk"],
    [
      "/docs/modules/ai/adapters",
      "/docs/modules/ai/native-runtime",
      "/docs/modules/ai/deepagents",
      "/docs/modules/ai/ai-sdk",
      "/docs/api/agent-adapters",
      "/docs/api/integrations/langchain",
      "/docs/api/integrations/ai-sdk",
    ],
    "Adapter protocol version 1, on Bun and Node, with each SDK inside the supported range its package declares",
  ),
  core(
    "Graph workflows",
    ["@relkit/langchain"],
    ["/docs/modules/ai/graphs-persistence"],
    "With the checkpoint and memory drivers the guide lists as supported",
  ),
  core("Docker image of relkit docker", ["@relkit/cli"], ["/docs/modules/deployment/docker"]),
  labs(
    "Inngest job adapter",
    ["@relkit/inngest"],
    ["/docs/modules/jobs/providers/inngest", "/docs/api/integrations/inngest"],
  ),
  labs(
    "Trigger.dev job adapter",
    ["@relkit/trigger"],
    ["/docs/modules/jobs/providers/trigger", "/docs/api/integrations/trigger"],
  ),
  // The Labs capabilities of the Core database module: their sources are in LABS_SOURCES_IN_CORE.
  labs("Database filters", [], ["/docs/modules/database/filters"]),
  labs("Read replicas", [], ["/docs/modules/database/read-replicas"]),
  labs("Database views", [], ["/docs/modules/database/views"]),
  labs("Entity hooks and audit trail", [], ["/docs/modules/database/hooks-and-audit"]),
  labs("Sentry telemetry", ["@relkit/sentry"], ["/docs/api/integrations/sentry"]),
  labs("OTLP telemetry", ["@relkit/otlp"], ["/docs/api/integrations/otlp"]),
];

/**
 * Labs subpaths of a Core package: their declarations carry `@experimental`. `relkit/database/advanced`
 * is Labs (docs/adr/0010-mikroorm-database-module.md), inside the Core `relkit` package.
 */
export const LABS_SOURCES_IN_CORE: ReadonlySet<string> = new Set([
  "packages/relkit/src/database/advanced.ts",
  "packages/relkit/src/database/advanced-orm.ts",
  // Labs capabilities of relkit/database (filters, replicas, views, hooks and audit). The option
  // and context types are shared with Core, and only the Labs members carry the tag.
  "packages/relkit/src/database/entity-filters.ts",
  "packages/relkit/src/database/replica-session.ts",
  "packages/relkit/src/database/replica-positions.ts",
  "packages/relkit/src/database/replica-activation.ts",
  "packages/relkit/src/database/causal-token.ts",
  "packages/relkit/src/database/define-view.ts",
  "packages/relkit/src/database/define-view.types.ts",
  "packages/relkit/src/database/entity-lifecycle.ts",
  "packages/relkit/src/database/entity-lifecycle-options.ts",
  "packages/relkit/src/database/audit-entity.ts",
  "packages/client/src/causal-fetch.ts",
  "packages/relkit/src/database/define-entity.types.ts",
  "packages/relkit/src/database/define-database.types.ts",
  "packages/relkit/src/functions/function-descriptor.types.ts",
  "packages/relkit/src/functions/function-context.types.ts",
  "packages/relkit/src/functions/define-function-inference.types.ts",
  "integrations/packages/postgres/src/replicas.ts",
  "integrations/packages/postgres/src/providers.types.ts",
  "integrations/packages/mysql/src/replicas.ts",
  "integrations/packages/mysql/src/providers.types.ts",
  "integrations/packages/mongodb/src/replicas.ts",
  "integrations/packages/mongodb/src/providers.types.ts",
]);
