/** Checks the Docs tab order, and that every sidebar row shows its page's own short label or its title. */
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { SidebarItemConfig } from "blume/schema";
import { frontmatterValue } from "../lib/page-types.js";
import { documentationSidebar } from "../scripts/generate-navigation.js";

type Group = Exclude<SidebarItemConfig, string>;
const content = resolve(import.meta.dir, "../content");

/** Reads the source of the page a route serves.
 * @param route - Site path. @returns The page source. */
function pageSource(route: string): string {
  const file = [`${route}.mdx`, `${route}/index.mdx`]
    .map((path) => resolve(content, `.${path}`))
    .find(existsSync);
  if (file === undefined) throw new Error(`No page for ${route}`);
  return readFileSync(file, "utf8");
}

/** Lists every row of the sidebar tree, groups before their rows.
 * @param items - Sidebar rows. @returns The rows, flattened. */
function rows(items: readonly SidebarItemConfig[]): SidebarItemConfig[] {
  return items.flatMap((item) =>
    typeof item === "string" ? [item] : [item, ...rows(item.items ?? [])],
  );
}

/** The label a page asks for: its `sidebar.label`, else its title.
 * @param source - Page source. @returns The label and whether the page set its own. */
function shownLabel(source: string): { label: string | undefined; own: boolean } {
  const own = /^sidebar:\n(?: {2}.*\n)*? {2}label:\s*(.+)$/mu.exec(source)?.[1]?.trim();
  return { label: own ?? frontmatterValue(source, "title"), own: own !== undefined };
}

const groups = documentationSidebar.filter((item): item is Group => typeof item !== "string");
const group = (label: string) => groups.find((item) => item.label === label)!;
const labels = (items: readonly SidebarItemConfig[] = []) =>
  items.map((item) => (typeof item === "string" ? shownLabel(pageSource(item)).label : item.label));

test("every sidebar row shows its page's own label or its title, and an own label is short", () => {
  const different: string[] = [];
  for (const row of rows(documentationSidebar)) {
    const route = typeof row === "string" ? row : row.root;
    if (route === undefined) continue;
    const { label, own } = shownLabel(pageSource(route));
    if (typeof row !== "string" && row.label !== label)
      different.push(`${route}: group label "${row.label}", page label "${label}"`);
    if (own && (label ?? "").split(" ").length > 3)
      different.push(`${route}: sidebar.label "${label}" is longer than three words`);
  }
  expect(different).toEqual([]);
});

test("the Docs tab runs Get started, the tutorial, Concepts, Build, Run and operate, Integrations, then About RelKit", () => {
  expect(groups.slice(0, 7).map((item) => item.label)).toEqual([
    "Get started",
    "Build the Orders API",
    "Concepts",
    "Build",
    "Run and operate",
    "Integrations",
    "About RelKit",
  ]);
  expect(group("Get started").items).toEqual([
    "/docs",
    "/docs/learn/create-an-app",
    "/docs/learn/installation",
    "/docs/learn/coding-agents",
  ]);
  const tutorial = group("Build the Orders API");
  expect(tutorial.root).toBe("/docs/learn");
  expect(tutorial.items).toEqual([
    "/docs/learn/first-route",
    "/docs/learn/save-orders",
    "/docs/learn/protect-orders",
    "/docs/learn/test-orders",
    "/docs/learn/local-development",
    "/docs/learn/build-and-run",
    "/docs/learn/next-steps",
  ]);
});

test("Run and operate groups its pages by task, then the CLI and troubleshooting", () => {
  expect(labels(group("Run and operate").items)).toEqual([
    "Develop",
    "Observe",
    "Deploy",
    "Use the CLI",
    "Troubleshooting",
  ]);
});

test("capability groups carry their package noun, in the sitemap order", () => {
  expect(labels(group("Build").items).slice(0, 11)).toEqual([
    "Services",
    "Routes",
    "Database",
    "Auth",
    "Buckets",
    "Cache",
    "Events",
    "Jobs",
    "Client",
    "Realtime",
    "Agents and tools",
  ]);
});

test("the eight About RelKit pages sit below the capability groups", () => {
  expect(labels(group("About RelKit").items)).toEqual([
    "Why RelKit",
    "FAQ",
    "Core and Labs",
    "Versioning and upgrades",
    "Roadmap",
    "Benchmarks",
    "Metrics",
    "Changelog",
  ]);
});
