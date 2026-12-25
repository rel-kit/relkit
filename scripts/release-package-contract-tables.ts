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
  "emails",
  "pdfs",
  "notifications",
] as const;

/**
 * Entry points only `relkit` publishes from its application facade: `relkit/app` is the former root
 * surface, and `relkit/effect` holds the Effect forms.
 */
export const relkitFacadeSubpaths = { app: "index", effect: "effect" } as const;

/** Single leaves `relkit` publishes from an area without that area's root: subpath to `dist` file. */
export const relkitAreaLeaves = {
  "emails/provider": "emails/provider",
  "emails/runtime": "emails/runtime",
  "notifications/provider": "notifications/provider",
  "pdfs/runtime": "pdfs/runtime",
} as const;

/** Former packages merged into `relkit`; each keeps its exports under `relkit/<area>`. */
export const relkitAreas = [
  "agent-adapters",
  "agents",
  "buckets",
  "cache",
  "config",
  "contracts",
  "database",
  "diagnostics",
  "engine",
  "events",
  "functions",
  "graph",
  "inspector-api",
  "invocation",
  "jobs",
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
};

/** Integration packages expose finite capability leaves beside their catalog root. */
export const integrationSubpaths: Readonly<Record<string, readonly string[]>> = {
  "@relkit/otlp": ["runtime"],
  "@relkit/redis": ["runtime"],
  "@relkit/s3": ["runtime"],
  "@relkit/resend": ["runtime"],
  "@relkit/usesend": ["runtime"],
  "@relkit/fcm": ["runtime", "client"],
  "@relkit/onesignal": ["runtime", "client"],
  "@relkit/ses": ["runtime"],
  "@relkit/sentry": ["runtime"],
  "@relkit/inngest": ["runtime", "deployment"],
  "@relkit/trigger": ["runtime", "deployment"],
  "@relkit/postgres": ["runtime", "database"],
  "@relkit/mysql": ["database"],
  "@relkit/mongodb": ["database", "migrations"],
  "@relkit/ai-sdk": ["runtime"],
};
