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
      "relkit/contracts",
      "relkit/graph",
      "relkit/engine",
      "relkit/invocation",
      "relkit/diagnostics",
      "relkit/provider",
      "relkit/runtime-effect",
    ],
    ["/docs/concepts/application"],
  ),
  core("Functions", ["relkit/functions"], ["/docs/concepts/functions"]),
  core("Services", ["relkit/services"], ["/docs/build/services"]),
  core(
    "Routes",
    ["relkit/routes", "relkit/runtime-hono", "relkit/runtime"],
    ["/docs/build/routes"],
  ),
  core("Schemas", ["relkit/schema", "relkit/openapi"], ["/docs/concepts/schemas"]),
  core("Env and config", ["relkit/config"], ["/docs/concepts/environment"]),
  core("Events", ["relkit/events"], ["/docs/build/events"]),
  core(
    "Jobs and schedules with Postgres",
    ["relkit/jobs", "@relkit/postgres"],
    ["/docs/build/jobs"],
  ),
  core(
    "Postgres durable backend",
    ["@relkit/postgres"],
    ["/docs/integrations/postgres", "/docs/api/integrations/postgres"],
  ),
  core("Cache", ["relkit/cache", "@relkit/redis"], ["/docs/build/cache"]),
  core("Buckets", ["relkit/buckets", "@relkit/s3"], ["/docs/build/buckets"]),
  core("Database module", ["relkit/database"], ["/docs/build/database/define"]),
  core("MySQL database", ["@relkit/mysql"], ["/docs/integrations/mysql"]),
  core("MongoDB database", ["@relkit/mongodb"], ["/docs/integrations/mongodb"]),
  core("Vector search", ["relkit/database"], ["/docs/build/database/vector-search"]),
  core("Better Auth", ["@relkit/better-auth"], ["/docs/build/auth/better-auth"]),
  core(
    "Built-in telemetry",
    ["relkit/observability", "@relkit/inspector"],
    ["/docs/operate/observability"],
  ),
  core("Typed client", ["@relkit/client"], ["/docs/build/client"]),
  core("Testing", ["@relkit/testing", "relkit/providers-local"], ["/docs/operate/testing"]),
  core("CLI", ["relkit", "@relkit/cli", "create-relkit"], ["/docs/operate/cli"]),
  core("Inspector", ["@relkit/inspector", "relkit/inspector-api"], ["/docs/operate/inspector"]),
  core("relkit mcp", ["@relkit/cli"], ["/docs/build/agents/mcp"]),
  core("Agent declarations and tools", ["relkit/agents", "relkit/tools"], ["/docs/build/agents"]),
  core("Bun and Node LTS runtimes", [], ["/docs/operate/runtimes"]),
  core("Integration catalog", ["create-relkit"], ["/docs/integrations"]),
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
    ["/docs/integrations/author-a-provider", "/docs/integrations/author-a-provider"],
    "The realtime provider contract is Core with Realtime, and the agent adapter contract with the agent adapters",
  ),
  core(
    "Realtime",
    ["relkit/realtime"],
    [
      "/docs/build/realtime",
      "/docs/build/realtime/channels",
      "/docs/build/realtime/access",
      "/docs/build/realtime/react",
      "/docs/build/realtime/presence",
      "/docs/build/realtime/recovery",
      "/docs/integrations/redis",
      "/docs/api/realtime",
    ],
    "The Redis provider, on Bun and Node",
  ),
  core(
    "Agent adapters (LangChain, DeepAgents and AI SDK)",
    ["relkit/agent-adapters", "@relkit/langchain", "@relkit/ai-sdk"],
    [
      "/docs/build/agents/adapters",
      "/docs/integrations/langchain",
      "/docs/build/agents/deepagents",
      "/docs/integrations/ai-sdk",
      "/docs/api/agent-adapters",
      "/docs/api/integrations/langchain",
      "/docs/api/integrations/ai-sdk",
    ],
    "Adapter protocol version 1, on Bun and Node, with each SDK inside the supported range its package declares",
  ),
  core(
    "Graph workflows",
    ["@relkit/langchain"],
    ["/docs/build/agents/graphs"],
    "With the checkpoint and memory drivers the guide lists as supported",
  ),
  // The four capabilities of the Core database module, tested on every database that offers them.
  core("Database filters", [], ["/docs/build/database/filters"]),
  core("Read replicas", [], ["/docs/build/database/read-replicas"]),
  core("Database views", [], ["/docs/build/database/views"]),
  core("Entity hooks and audit trail", [], ["/docs/build/database/hooks-and-audit"]),
  core("Docker image of relkit docker", ["@relkit/cli"], ["/docs/operate/deploy-docker"]),
  labs(
    "Emails",
    ["relkit/emails"],
    [
      "/docs/build/emails",
      "/docs/build/emails/send",
      "/docs/build/emails/schedule",
      "/docs/build/emails/batch",
      "/docs/build/emails/failures",
      "/docs/build/emails/local-outbox",
      "/docs/build/emails/templates",
      "/docs/build/emails/preview",
      "/docs/build/emails/testing",
      "/docs/integrations/author-an-email-adapter",
      "/docs/api/emails",
    ],
  ),
  labs(
    "PDFs",
    ["relkit/pdfs"],
    [
      "/docs/build/pdfs",
      "/docs/build/pdfs/fonts-and-images",
      "/docs/build/pdfs/blocks",
      "/docs/build/pdfs/preview",
      "/docs/api/pdfs",
    ],
  ),
  labs("Exported services", [], ["/docs/build/services/export"]),
  labs(
    "Resend email adapter",
    ["@relkit/resend"],
    ["/docs/integrations/resend", "/docs/api/integrations/resend"],
  ),
  labs(
    "useSend email adapter",
    ["@relkit/usesend"],
    ["/docs/integrations/usesend", "/docs/api/integrations/usesend"],
  ),
  labs(
    "Amazon SES email adapter",
    ["@relkit/ses"],
    ["/docs/integrations/ses", "/docs/api/integrations/ses"],
  ),
  labs(
    "Inngest job adapter",
    ["@relkit/inngest"],
    ["/docs/integrations/inngest", "/docs/api/integrations/inngest"],
  ),
  labs(
    "Trigger.dev job adapter",
    ["@relkit/trigger"],
    ["/docs/integrations/trigger", "/docs/api/integrations/trigger"],
  ),
  labs(
    "Sentry telemetry",
    ["@relkit/sentry"],
    ["/docs/integrations/sentry", "/docs/api/integrations/sentry"],
  ),
  labs(
    "OTLP telemetry",
    ["@relkit/otlp"],
    ["/docs/integrations/otlp", "/docs/api/integrations/otlp"],
  ),
];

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
  ],
  PDFs: [
    "packages/relkit/src/graph/template-nodes.types.ts",
    "packages/cli/src/cli-help-add-templates.ts",
    "packages/create-relkit/src/add-types.ts",
    "packages/relkit/src/inspector-api/template-authority.ts",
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
