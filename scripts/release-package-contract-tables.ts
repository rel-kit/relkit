/**
 * Defines pure authoring and integration subpath inventories for release checks.
 * Export rendering owns conditions and dist mappings; these lists authorize only
 * intentional entry points, including the prepared server's host leaf.
 */

/** Application authoring and host runtime leaves required by packed manifests. */
export const appSubpaths = [
  "schema",
  "config",
  "host",
  "routes",
  "functions",
  "events",
  "realtime",
  "agents",
  "jobs",
  "tasks",
  "cache",
  "tools",
  "buckets",
  "services",
] as const;

/**
 * Entry points only `relkit` publishes from its application facade: `relkit/app` is the former root
 * that the deprecated `@relkit/app` re-exports, and `relkit/effect` holds the Effect forms.
 */
export const relkitFacadeSubpaths = { app: "index", effect: "effect" } as const;

/** Former packages merged into `relkit`; each keeps its exports under `relkit/<area>`. */
export const relkitAreas = [
  "agent-adapters",
  "agents",
  "buckets",
  "cache",
  "config",
  "contracts",
  "database",
  "deploy",
  "diagnostics",
  "engine",
  "events",
  "functions",
  "graph",
  "inspector-api",
  "invocation",
  "jobs",
  "local-service",
  "observability",
  "openapi",
  "provider",
  "providers-local",
  "realtime",
  "routes",
  "runtime",
  "runtime-effect",
  "runtime-hono",
  "schema",
  "services",
  "tools",
] as const;

/** Former packages merged into tool and integration packages, keyed by the owner's directory. */
export const mergedAreas: Readonly<Record<string, readonly string[]>> = {
  cli: ["compiler", "client-generator", "supervisor"],
  inspector: ["observability-local"],
  pulumi: ["deploy-pulumi"],
};

/** Integration packages expose finite capability leaves beside their catalog root. */
export const integrationSubpaths: Readonly<Record<string, readonly string[]>> = {
  "@relkit/aws": ["host", "infrastructure", "access"],
  "@relkit/cloudflare": ["runtime", "workers"],
  "@relkit/docker": ["runtime"],
  "@relkit/local": ["runtime"],
  "@relkit/otlp": ["runtime"],
  "@relkit/pulumi": ["engine"],
  "@relkit/redis": ["runtime", "local-recipe"],
  "@relkit/s3": ["runtime", "local-recipe"],
  "@relkit/sentry": ["runtime"],
  "@relkit/inngest": ["runtime", "local-recipe", "deployment"],
  "@relkit/trigger": ["runtime", "local-recipe", "deployment"],
  "@relkit/effect-mq": ["runtime", "local-recipe", "deployment"],
  "@relkit/postgres": ["runtime", "drizzle"],
  "@relkit/ai-sdk": ["runtime"],
};
