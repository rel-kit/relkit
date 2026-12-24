/**
 * Maps each `RELKIT_*` code to the overview page of the capability it belongs to. The prefix table
 * names today's overview URLs; each one is resolved through the page inventory, so the links
 * follow Phase 2 page moves without regenerating from edited prose.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseInventory } from "../lib/docs-inventory.js";

/** Overview page a code links to, as a site path and the page title. */
export interface ErrorOverview {
  readonly href: string;
  readonly title: string;
}

const NOTIFICATIONS = "/docs/build/notifications";
const JOBS = "/docs/build/jobs";
const CLI = "/docs/operate/cli";
const INSPECTOR = "/docs/operate/inspector";
const OBSERVABILITY = "/docs/operate/observability";
const DEPLOYMENT = "/docs/operate/deploy-docker";
const BUILD = "/docs/build";

/** Code slug prefixes, without `relkit-`, and the overview each one belongs to. The longest match wins. */
const PREFIXES: readonly (readonly [string, string])[] = [
  ...["job-", "jobs-", "task-", "pending-", "progress-", "retry-"].map(
    (prefix) => [prefix, JOBS] as const,
  ),
  ["inngest-", "/docs/integrations/inngest"],
  ["trigger-", "/docs/integrations/trigger"],
  ["native-suspension", JOBS],
  ["local-task-sleep", JOBS],
  ["deprecated-task-logging", JOBS],
  ["deprecated-check-boolean", "/docs/operate/cli/check"],
  ["stream-", "/docs/build/realtime"],
  ["cache-", "/docs/build/cache"],
  // `relkit cache` manages the check cache, which the CLI page documents.
  ["cache-usage", CLI],
  ["bucket-", "/docs/build/buckets"],
  ["storage-", "/docs/build/buckets"],
  ["event-", "/docs/build/events"],
  ...["agent-", "model-", "tool-", "approval-"].map(
    (prefix) => [prefix, "/docs/build/agents"] as const,
  ),
  ["notification-", NOTIFICATIONS],
  ["notification-preference", `${NOTIFICATIONS}/inbox`],
  ...["notification-provider-option", "notification-payload-too-large"].map(
    (prefix) => [prefix, `${NOTIFICATIONS}/push`] as const,
  ),
  ...[
    "notification-broadcast",
    "notification-group",
    "notification-server-only",
    "notification-identity",
  ].map((prefix) => [prefix, `${NOTIFICATIONS}/broadcasts`] as const),
  ...[
    "notification-connection-refused",
    "notification-sync-failed",
    "push-local-outbox",
    "dev-send-push-no-entry",
  ].map((prefix) => [prefix, `${NOTIFICATIONS}/delivery`] as const),
  ["auth-", "/docs/build/auth"],
  ["deprecated-better-auth-", "/docs/build/auth"],
  ...["db-", "database-", "test-database-"].map(
    (prefix) => [prefix, "/docs/build/database"] as const,
  ),
  ["client-", "/docs/build/client"],
  ...[
    "route-",
    "method-",
    "middleware-",
    "missing-middleware",
    "input-validation",
    "output-validation",
    "rate-limit-",
  ].map((prefix) => [prefix, "/docs/build/routes"] as const),
  ...[
    "service-",
    "dependency-",
    "domain-",
    "id-",
    "duplicate-id",
    "error-id-",
    "function-error-",
    "generated-function-",
    "boundary-",
    "transform-",
    "missing-transform",
    "missing-target",
    "mapping-",
    "normalization-",
  ].map((prefix) => [prefix, "/docs/build/services"] as const),
  ["service-export-", "/docs/build/services/export"],
  ["service-export-peer", "/docs/build/services/export-build"],
  ["service-export-member-unplaced", "/docs/build/services/export-build"],
  ["service-import-", "/docs/build/services/import"],
  ...["inspector-", "inspection-"].map((prefix) => [prefix, INSPECTOR] as const),
  ...["observability-", "early-telemetry-", "telemetry-"].map(
    (prefix) => [prefix, OBSERVABILITY] as const,
  ),
  ["mcp-", "/docs/operate/mcp"],
  ["mcp-approval-", "/docs/build/agents/mcp"],
  ["evaluator-", "/docs/operate/cli/check"],
  ...["docker-", "candidate-", "drain-", "application-"].map(
    (prefix) => [prefix, DEPLOYMENT] as const,
  ),
  ...["provider-", "runtime-", "local-provider-"].map(
    (prefix) => [prefix, "/docs/integrations"] as const,
  ),
  ...[
    "add-",
    "create-",
    "build-",
    "check-",
    "dev-",
    "start-",
    "doctor-",
    "env-",
    "environment-",
    "graph-",
    "migrate-",
    "layout-",
    "project-",
    "cli-",
    "command-",
    "unknown-command",
    "config-",
    "convention-",
    "manifest-",
    "descriptor-",
    "app-",
    "deprecated-app-",
    "artifact-",
    "source-",
    "path-",
    "typescript-",
  ].map((prefix) => [prefix, CLI] as const),
];

/**
 * Finds the overview page a code belongs to, as it exists today.
 * @param code - Code such as `RELKIT_CACHE_KEY_INVALID`.
 * @returns Overview page path before inventory resolution; the Build index when no prefix matches.
 */
export function overviewFor(code: string): string {
  const slug = code
    .toLowerCase()
    .replaceAll("_", "-")
    .replace(/^relkit-/u, "");
  let best: readonly [string, string] | undefined;
  for (const entry of PREFIXES)
    if (slug.startsWith(entry[0]) && (best === undefined || entry[0].length > best[0].length))
      best = entry;
  return best?.[1] ?? BUILD;
}

/**
 * Builds a resolver from an overview path to its current page and title.
 * The inventory's `target_url` is used once that page exists; until then the path itself is.
 * When neither exists, `redirects.json` supplies the final URL.
 * @param content - Docs content directory; `data/docs-inventory.csv` and `redirects.json` sit beside it.
 * @returns Function from an overview path to its link target.
 * @throws When an overview page cannot be found, naming the path to update in this file.
 */
export function overviewResolver(content: string): (path: string) => ErrorOverview {
  const app = join(content, "..");
  const targets = new Map(
    parseInventory(readFileSync(join(app, "data/docs-inventory.csv"), "utf8")).map((row) => [
      row.url,
      row.target_url,
    ]),
  );
  const redirects = new Map(
    (
      JSON.parse(readFileSync(join(app, "redirects.json"), "utf8")) as {
        from: string;
        to: string;
      }[]
    ).map(({ from, to }) => [from, to]),
  );
  const file = (href: string) =>
    [join(content, `${href.slice(1)}.mdx`), join(content, href.slice(1), "index.mdx")].find(
      (path) => existsSync(path),
    );
  return (path) => {
    const candidates = [targets.get(path), path, redirects.get(path)];
    for (const href of candidates) {
      const found = href ? file(href) : undefined;
      if (href && found) return { href, title: pageTitle(found) };
    }
    throw new Error(`No overview page exists for ${path}; update scripts/error-capabilities.ts.`);
  };
}

/** Reads a page's frontmatter title. @param path - MDX file. @returns The title. */
function pageTitle(path: string): string {
  const match = /^title:\s*(.+)$/mu.exec(readFileSync(path, "utf8").split("\n---")[0]!);
  if (!match) throw new Error(`${path} has no title.`);
  return match[1]!.trim().replace(/^(["'])(.*)\1$/u, "$2");
}
