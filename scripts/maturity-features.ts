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
  // The Labs capabilities of the Core database module: their sources are in LABS_SOURCES_BY_FEATURE.
  labs("Database filters", [], ["/docs/modules/database/filters"]),
  labs("Read replicas", [], ["/docs/modules/database/read-replicas"]),
  labs("Database views", [], ["/docs/modules/database/views"]),
  labs("Entity hooks and audit trail", [], ["/docs/modules/database/hooks-and-audit"]),
  labs("Sentry telemetry", ["@relkit/sentry"], ["/docs/api/integrations/sentry"]),
  labs("OTLP telemetry", ["@relkit/otlp"], ["/docs/api/integrations/otlp"]),
];

const DATABASE = "packages/relkit/src/database";
const FUNCTIONS = "packages/relkit/src/functions";
const replicaEntry = (name: string) => [
  `integrations/packages/${name}/src/replicas.ts`,
  `integrations/packages/${name}/src/providers.types.ts`,
];

/**
 * Labs sources inside Core packages, by the feature that owns them: their declarations carry
 * `@experimental`. A file is exempt from the Core tag check only while one of its features is Labs,
 * so moving a feature to Core fails the check until its tags go, in the same change. A key that is
 * no row of the table, such as `relkit/database/advanced`
 * (docs/adr/0010-mikroorm-database-module.md), stays Labs. Option and context types shared with
 * Core carry the tag on their Labs members only.
 */
export const LABS_SOURCES_BY_FEATURE: Readonly<Record<string, readonly string[]>> = {
  "relkit/database/advanced": [`${DATABASE}/advanced.ts`, `${DATABASE}/advanced-orm.ts`],
  "Database filters": [
    `${DATABASE}/entity-filters.ts`,
    `${DATABASE}/entity-filters.types.ts`,
    `${DATABASE}/define-entity.types.ts`,
    `${DATABASE}/define-database.types.ts`,
  ],
  "Read replicas": [
    `${DATABASE}/replica-session.ts`,
    `${DATABASE}/replica-positions.ts`,
    `${DATABASE}/replica-activation.ts`,
    `${DATABASE}/causal-token.ts`,
    `${DATABASE}/causal-keys.ts`,
    "packages/client/src/causal-fetch.ts",
    `${FUNCTIONS}/function-descriptor.types.ts`,
    `${FUNCTIONS}/function-context.types.ts`,
    `${FUNCTIONS}/define-function-inference.types.ts`,
    ...replicaEntry("postgres"),
    ...replicaEntry("mysql"),
    ...replicaEntry("mongodb"),
  ],
  "Database views": [`${DATABASE}/define-view.ts`, `${DATABASE}/define-view.types.ts`],
  "Entity hooks and audit trail": [
    `${DATABASE}/entity-lifecycle.ts`,
    `${DATABASE}/entity-lifecycle-options.ts`,
    `${DATABASE}/entity-hooks.types.ts`,
    `${DATABASE}/audit-entity.ts`,
    `${DATABASE}/define-entity.types.ts`,
  ],
};

/**
 * The Labs sources inside Core packages for a maturity table.
 * @param features - The table.
 * @returns The files whose `@experimental` tags the Core check allows.
 */
export function labsSourcesInCore(
  features: readonly Pick<MaturityFeature, "name" | "tier">[] = MATURITY_FEATURES,
): ReadonlySet<string> {
  const core = new Set(features.filter(({ tier }) => tier === "core").map(({ name }) => name));
  return new Set(
    Object.entries(LABS_SOURCES_BY_FEATURE)
      .filter(([feature]) => !core.has(feature))
      .flatMap(([, files]) => files),
  );
}
