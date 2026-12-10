/** Run and operate: local development, testing, inspection, deployment and the CLI. */
import { group, relation } from "./guide-catalog-helpers.js";

export const operateGuideGroup = group("docs/operate", "Run and operate", "Wrench", [
  "index",
  "local-development",
  "local-services",
  "testing",
  "verify-config-change",
  "inspector",
  "observability",
  "mcp",
  "deploy-docker",
  "node",
  "runtimes",
  "cli",
  "troubleshooting",
]);

/** Sidebar groups of the Run and operate pages, by task, in sidebar order. */
export const operateGroups = (
  [
    [
      "Develop",
      "code",
      ["local-development", "local-services", "testing", "verify-config-change", "mcp"],
    ],
    ["Observe", "activity", ["inspector", "observability"]],
    ["Deploy", "cloud-upload", ["deploy-docker", "node", "runtimes"]],
  ] as const
).map(([label, icon, pages]) => ({
  label,
  icon,
  display: "flat" as const,
  items: pages.map((page) => `/docs/operate/${page}`),
}));

export const operateCliGroup = group("docs/operate/cli", "Use the CLI", "Terminal", [
  "index",
  "add",
  "check",
]);

export const operateGuideRelations = [
  relation("docs/operate/index", ["app", "testing"], ["templates/default/v1/api/package.json"]),
  relation(
    "docs/operate/local-development",
    ["app", "routes"],
    ["templates/default/v1/api/relkit.config.ts"],
  ),
  relation(
    "docs/operate/local-services",
    ["integrations/redis", "integrations/s3", "testing"],
    ["packages/cli/src/commands/docker-compose-files.ts", "packages/testing/src/test-database.ts"],
  ),
  relation(
    "docs/operate/testing",
    ["testing"],
    ["templates/default/v1/api/tests/integration/orders.route.test.ts"],
  ),
  relation(
    "docs/operate/verify-config-change",
    ["app", "config"],
    ["templates/default/v1/api/relkit.config.ts"],
  ),
  relation(
    "docs/operate/inspector",
    ["app", "routes", "inspector", "observability-local"],
    ["tests/e2e/inspector-redesign.spec.ts"],
  ),
  relation(
    "docs/operate/observability",
    ["functions", "routes", "integrations/otlp", "integrations/sentry"],
    ["templates/default/v1/api/src/services/hello/functions/hello.function.ts"],
  ),
  relation(
    "docs/operate/mcp",
    ["cli-api", "inspector"],
    ["packages/cli/tests/commands/mcp.test.ts"],
  ),
  relation(
    "docs/operate/deploy-docker",
    ["app", "jobs", "events", "integrations/postgres"],
    ["templates/default/v1/tasks/relkit.config.ts"],
  ),
  relation("docs/operate/node", ["app", "testing"], ["templates/default/v1/api/package.json"]),
  relation(
    "docs/operate/runtimes",
    ["app", "testing", "database", "integrations/redis", "integrations/sentry"],
    ["templates/default/v1/api/relkit.config.ts"],
  ),
  relation(
    "docs/operate/troubleshooting",
    ["app", "testing"],
    ["templates/default/v1/api/package.json"],
  ),
  relation(
    "docs/operate/cli/index",
    ["cli-api", "create-relkit"],
    ["apps/docs/examples/public-api/tooling.ts"],
  ),
  relation(
    "docs/operate/cli/add",
    ["services", "functions", "routes"],
    ["templates/default/v1/api/src/services/orders/service.ts"],
  ),
  relation("docs/operate/cli/check", ["app"], ["packages/cli/src/commands/check-evaluation.ts"]),
] as const;
