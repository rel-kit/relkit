/** Pins the Docs sidebar the owner accepted on 2026-12-10, and that every row shows its page's own
 * short label or its title. */
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { SidebarItemConfig } from "blume/schema";
import config from "../blume.config.js";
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
  const own = /^sidebar:\n(?: {2}.*\n)*? {2}label:\s*(.+)$/mu
    .exec(source)?.[1]
    ?.trim()
    .replace(/^"(.*)"$/u, "$1");
  return { label: own ?? frontmatterValue(source, "title"), own: own !== undefined };
}

/** The label a row shows. @param item - Sidebar row. @returns Its label. */
function rowLabel(item: SidebarItemConfig): string | undefined {
  return typeof item === "string" ? shownLabel(pageSource(item)).label : item.label;
}

/** Routes a row links: its own page and every page below it, in sidebar order.
 * @param item - Sidebar row. @returns The routes. */
function routes(item: SidebarItemConfig): string[] {
  if (typeof item === "string") return [item];
  return [...(item.root ? [item.root] : []), ...(item.items ?? []).flatMap(routes)];
}

const groups = documentationSidebar.filter((item): item is Group => typeof item !== "string");
const top = (label: string) => groups.find((item) => item.label === label)!;
const sections = ["The basics", "Digging deeper", "Develop and ship", "More"];
const docsTab = groups.slice(0, sections.length + 1);
/** The collapsible groups of the Docs tab, Getting started first. */
const docsGroups = [
  docsTab[0]!,
  ...docsTab.slice(1).flatMap((section) => section.items as Group[]),
];
const docsGroup = (label: string) => docsGroups.find((item) => item.label === label)!;
const labels = (items: readonly SidebarItemConfig[] = []) => items.map(rowLabel);

test("the header links Docs, API reference, Blog and Changelog", () => {
  expect(config.navigation?.tabs?.map(({ label }) => label)).toEqual([
    "Docs",
    "API reference",
    "Blog",
    "Changelog",
  ]);
});

test("the Docs tab runs Getting started, then four sections of groups, in the decided order", () => {
  expect(groups.map((item) => item.label)).toEqual([
    "Getting started",
    ...sections,
    "Changelog",
    "Reference",
  ]);
  const sectionGroups = Object.fromEntries(
    sections.map((label) => [label, labels(top(label).items)]),
  );
  expect(sectionGroups).toEqual({
    "The basics": ["Core concepts", "Services", "Routes", "Database", "Auth", "Client"],
    "Digging deeper": [
      "Storage and cache",
      "Events and jobs",
      "Realtime",
      "Emails",
      "PDFs",
      "Notifications",
      "AI",
    ],
    "Develop and ship": ["Development", "Testing", "Deployment"],
    More: ["Guides", "Upgrading", "About"],
  });
});

test("a section is a plain heading and only Getting started starts open", () => {
  for (const label of sections) expect(top(label).display).toBe("flat");
  for (const group of docsGroups.flatMap((item) => rows([item]))) {
    if (typeof group === "string" || group.items === undefined) continue;
    expect([group.label, group.display]).toEqual([group.label, "group"]);
    expect([group.label, group.collapsed]).toEqual([
      group.label,
      group.label === "Getting started" ? false : undefined,
    ]);
  }
});

test("Getting started holds the first pages, then the tutorial chapters as a nested group", () => {
  const start = docsGroup("Getting started");
  expect(start.items?.slice(0, 5)).toEqual([
    "/docs",
    "/docs/learn/create-an-app",
    "/docs/learn/installation",
    "/docs/learn/project-structure",
    "/docs/learn/coding-agents",
  ]);
  expect(labels(start.items?.slice(0, 5))).toEqual([
    "Introduction",
    "Quickstart",
    "Installation",
    "Project structure",
    "Coding agents",
  ]);
  const tutorial = start.items?.[5] as Group;
  expect([tutorial.label, tutorial.root, start.items?.length]).toEqual([
    "Tutorial: Orders API",
    "/docs/learn",
    6,
  ]);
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

test("each integration sits under its topic, after the topic's own pages", () => {
  const integrations = (label: string) =>
    routes(docsGroup(label))
      .filter((route) => route.startsWith("/docs/integrations/"))
      .map((route) => route.slice("/docs/integrations/".length));
  expect(integrations("Database")).toEqual(["postgres", "mysql", "mongodb"]);
  expect(integrations("Storage and cache")).toEqual(["s3", "redis"]);
  expect(integrations("Events and jobs")).toEqual(["inngest", "trigger"]);
  expect(integrations("AI")).toEqual(["ai-sdk", "langchain"]);
  expect(integrations("Deployment")).toEqual(["otlp", "sentry"]);
  for (const label of ["Database", "Storage and cache", "Events and jobs", "AI", "Deployment"]) {
    const list = routes(docsGroup(label));
    const first = list.findIndex((route) => route.startsWith("/docs/integrations/"));
    expect(list.slice(first).every((route) => route.startsWith("/docs/integrations/"))).toBe(true);
  }
});

test("every testing page sits in the Testing group, the general page first", () => {
  const testing = routes(docsGroup("Testing"));
  expect(testing[0]).toBe("/docs/operate/testing");
  const elsewhere = docsGroups
    .filter((group) => group.label !== "Testing")
    .flatMap(routes)
    .filter((route) => /^\/docs\/(?:build|operate)\/.*testing$/u.test(route));
  expect(elsewhere).toEqual([]);
  expect(testing.length).toBeGreaterThan(3);
});

test("the guides are one flat list, and the upgrade guides run newest first", () => {
  const guides = docsGroup("Guides");
  expect(guides.root).toBe("/guides");
  expect(guides.items?.every((item) => typeof item === "string")).toBe(true);
  const upgrading = docsGroup("Upgrading");
  expect(upgrading.root).toBe("/guides/upgrade");
  expect(labels(upgrading.items).slice(0, 11)).toEqual([
    "1.11",
    "Better Auth 1.7.32",
    "Bun 1.4.1",
    "1.3",
    "1.0",
    "0.14",
    "0.13",
    "0.12",
    "0.11",
    "0.10",
    "0.9",
  ]);
  expect(labels(docsGroup("About").items)).toEqual([
    "Why RelKit",
    "Core and Labs",
    "Versioning and upgrades",
    "Roadmap",
    "Benchmarks",
    "Metrics",
    "FAQ",
  ]);
});

test("every Docs row shows a label of at most three words", () => {
  const long = docsTab
    .flatMap((item) => rows([item]))
    .map(rowLabel)
    .filter((label) => (label ?? "").split(" ").length > 3);
  expect(long).toEqual([]);
});

test("every sidebar row shows its page's own label or its title, and an own label is short", () => {
  const different: string[] = [];
  for (const row of rows(documentationSidebar)) {
    const route = typeof row === "string" ? row : row.root;
    if (route === undefined) continue;
    const { label, own } = shownLabel(pageSource(route));
    // A section heading carries the decided section name and links the hub page under it.
    const section = typeof row !== "string" && sections.includes(row.label);
    if (typeof row !== "string" && !section && row.label !== label)
      different.push(`${route}: group label "${row.label}", page label "${label}"`);
    if (own && (label ?? "").split(" ").length > 3)
      different.push(`${route}: sidebar.label "${label}" is longer than three words`);
  }
  expect(different).toEqual([]);
});

test("every group opens in place: no group drills into its own sub-menu", () => {
  const sidebar = config.navigation?.sidebar;
  expect(sidebar !== undefined && "display" in sidebar ? sidebar.display : undefined).not.toBe(
    "page",
  );
  const drills = rows(documentationSidebar).filter(
    (row) => typeof row !== "string" && row.display === "page",
  );
  expect(drills).toEqual([]);
});

test("the sidebar remembers open groups and its scroll per tab, before it paints", () => {
  const components = readFileSync(resolve(import.meta.dir, "../components.ts"), "utf8");
  expect(components).toContain('Sidebar: "./components/sidebar.astro"');
  const sidebar = readFileSync(resolve(import.meta.dir, "../components/sidebar.astro"), "utf8");
  // Every group's rows are in the page, so a remembered group reopens without a fetch.
  expect(sidebar).toContain("fragmentBase={undefined}");
  // An inline script, not a module: it runs right after the tree, before the list paints.
  expect(sidebar).toMatch(/<script is:inline data-relkit-sidebar-state>/u);
  for (const part of ["sessionStorage", "astro:after-swap", "scrollTop", 'aria-current="page"'])
    expect(sidebar).toContain(part);
});

test("a group's chevron points down while closed and up while open", () => {
  const theme = readFileSync(resolve(import.meta.dir, "../theme.css"), "utf8");
  expect(theme).toMatch(/\.blume-nav-summary > span:last-child \{\n {2}rotate: 90deg;/u);
  expect(theme).toMatch(
    /details\[open\] > \.blume-nav-summary > span:last-child \{\n {2}rotate: -90deg;/u,
  );
  expect(theme).toMatch(/prefers-reduced-motion: reduce/u);
});
