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

const JOBS = "/docs/modules/jobs";
const CLI = "/docs/modules/cli";
const OPERATIONS = "/docs/modules/operations";
const DEPLOYMENT = "/docs/modules/deployment";
const MODULES = "/docs/modules";

/** Code slug prefixes, without `relkit-`, and the overview each one belongs to. The longest match wins. */
const PREFIXES: readonly (readonly [string, string])[] = [
  ...["job-", "jobs-", "task-", "pending-", "progress-", "retry-", "trigger-", "inngest-"].map(
    (prefix) => [prefix, JOBS] as const,
  ),
  ["native-suspension", JOBS],
  ["local-task-sleep", JOBS],
  ["deprecated-task-logging", JOBS],
  ["stream-", "/docs/modules/realtime"],
  ["cache-", "/docs/modules/caching"],
  ["bucket-", "/docs/modules/storage"],
  ["storage-", "/docs/modules/storage"],
  ["event-", "/docs/modules/events"],
  ...["agent-", "model-", "tool-", "approval-"].map(
    (prefix) => [prefix, "/docs/modules/ai"] as const,
  ),
  ["auth-", "/docs/modules/auth"],
  ["deprecated-better-auth-", "/docs/modules/auth"],
  ...["db-", "database-", "test-database-"].map(
    (prefix) => [prefix, "/docs/modules/database"] as const,
  ),
  ["client-", "/docs/modules/client"],
  ...[
    "route-",
    "method-",
    "middleware-",
    "missing-middleware",
    "input-validation",
    "output-validation",
    "rate-limit-",
  ].map((prefix) => [prefix, "/docs/modules/http"] as const),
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
  ].map((prefix) => [prefix, "/docs/modules/service"] as const),
  ...["inspector-", "inspection-", "observability-", "early-telemetry-", "telemetry-", "mcp-"].map(
    (prefix) => [prefix, OPERATIONS] as const,
  ),
  ...["docker-", "candidate-", "drain-", "application-"].map(
    (prefix) => [prefix, DEPLOYMENT] as const,
  ),
  ...["provider-", "runtime-", "local-provider-"].map(
    (prefix) => [prefix, "/docs/modules/integrations"] as const,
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
    "evaluator-",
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
 * @returns Overview page path before inventory resolution; the Modules index when no prefix matches.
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
  return best?.[1] ?? MODULES;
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
