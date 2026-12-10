/** Shares catalog ordering between generated metadata and the site-wide Blume sidebar. */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { SidebarDisplay, SidebarItemConfig } from "blume/schema";
import { apiPackageDefinitions } from "./documentation-catalog.js";
import { changelogSlugs } from "./generate-changelog.js";
import { guideGroups, movedGroups } from "./guide-catalog.js";
import type { Emit } from "./generation.types.js";
import { aboutPages as projectPages } from "./project-pages-catalog.js";
import { sidebarSections, type SidebarGroupSpec } from "./sidebar-catalog.js";

const groups = [
  {
    directory: "docs",
    title: "Documentation",
    icon: "book-open",
    pages: ["index", "learn", ...projectPages, "api", "glossary", "errors"],
    display: "flat",
  },
  {
    directory: "docs/changelog",
    title: "Changelog",
    icon: "history",
    pages: ["index", ...changelogSlugs],
    display: "page",
  },
  {
    directory: "docs/modules",
    title: "Build",
    icon: "blocks",
    pages: [
      "service",
      "http",
      "database",
      "auth",
      "storage",
      "caching",
      "events",
      "jobs",
      "client",
      "realtime",
      "ai",
    ],
    display: "page",
  },
  {
    directory: "guides",
    title: "Guides",
    icon: "book-open",
    // The guide groups, in catalog order.
    pages: [
      "index",
      ...guideGroups
        .filter(({ directory }) => directory.startsWith("guides/"))
        .map(({ directory }) => directory.slice("guides/".length)),
    ],
    display: "flat",
  },
  ...guideGroups.map(({ directory, title, icon, pages }) => ({
    directory,
    title,
    icon: icon.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase(),
    pages,
    display: directory.startsWith("guides/") || directory === "docs/learn" ? "flat" : "page",
  })),
  {
    directory: "docs/api",
    title: "Reference",
    icon: "braces",
    pages: [
      "index",
      "public",
      "configuration-file",
      "cli",
      "inspector-protocol",
      ...apiPackageDefinitions.filter(({ group }) => group === "core").map(({ slug }) => slug),
      "integrations",
    ],
    display: "flat",
  },
  {
    directory: "docs/api/integrations",
    title: "Integrations",
    icon: "plug",
    pages: apiPackageDefinitions
      .filter(({ group }) => group === "integrations")
      .map(({ slug }) => slug.replace("integrations/", "")),
    display: "page",
  },
];

const content = fileURLToPath(new URL("../content", import.meta.url));

/** Reads the frontmatter of a page that sets `labs: true`, so its sidebar row carries the badge.
 * @param route - Page route without the leading slash.
 * @returns The page's sidebar label and icon, or undefined for a Core page. */
function labsPage(route: string): { label: string; icon?: string } | undefined {
  const file = [`${route}.mdx`, `${route}/index.mdx`]
    .map((path) => resolve(content, path))
    .find(existsSync);
  const meta = file && /^---\n([\s\S]*?)\n---/u.exec(readFileSync(file, "utf8"))?.[1];
  if (!meta || !/^labs:\s*true\s*$/mu.test(meta)) return undefined;
  const value = (pattern: RegExp) =>
    pattern
      .exec(meta)?.[1]
      ?.trim()
      .replace(/^"(.*)"$/u, "$1");
  const icon = value(/^ {2}icon:\s*(.+)$/mu);
  return {
    label: value(/^ {2}label:\s*(.+)$/mu) ?? value(/^title:\s*(.+)$/mu) ?? route,
    ...(icon ? { icon } : {}),
  };
}

/** Builds a catalog group for the API reference and changelog tabs, linking its overview
 * through the group heading.
 * @param path - Content directory or leaf page slug.
 * @returns A native Blume group or page route, preserving catalog order. */
function catalogItem(path: string): SidebarItemConfig {
  const group = groups.find((item) => item.directory === path);
  if (!group) return pageRow(`/${path}`);
  const hasIndex = group.pages.some((page) => page === "index");
  return {
    label: group.title,
    icon: group.icon,
    ...(hasIndex ? { root: `/${path}` } : {}),
    display: group.display as SidebarDisplay,
    items: group.pages
      .filter((page) => page !== "index")
      .map((page) => catalogItem(`${path}/${page}`)),
  };
}

/** A page row; a Labs page carries the "Labs" badge beside its own label.
 * @param route - Page route. @returns The row. */
function pageRow(route: string): SidebarItemConfig {
  const labs = labsPage(route.slice(1));
  return labs ? { ...labs, root: route, badge: "Labs" } : route;
}

/** Builds one collapsible group of the Docs sidebar; only an `open` group starts open.
 * @param spec - Group from the sidebar catalog. @returns A Blume group. */
function docsGroup(spec: SidebarGroupSpec): SidebarItemConfig {
  return {
    label: spec.label,
    ...(spec.root ? { root: spec.root } : {}),
    ...(spec.root && labsPage(spec.root.slice(1)) ? { badge: "Labs" } : {}),
    display: "group",
    ...(spec.open ? { collapsed: false } : {}),
    items: spec.items.map((item) => (typeof item === "string" ? pageRow(item) : docsGroup(item))),
  };
}

type SidebarGroup = Exclude<SidebarItemConfig, string>;

/** Reads one catalog group's rows, which always exist for a known directory.
 * @param directory - Content directory owning the group. @returns Its configured rows. */
function groupItems(directory: string): SidebarItemConfig[] {
  return (catalogItem(directory) as SidebarGroup).items ?? [];
}

const coreReference = new Set(
  apiPackageDefinitions
    .filter(({ group }) => group === "core")
    .map(({ slug }) => `/docs/api/${slug}`),
);
const referencePages = groupItems("docs/api").filter(
  (item) => typeof item === "string" || item.items === undefined,
);
const isCoreReference = (item: SidebarItemConfig) =>
  typeof item === "string" && coreReference.has(item);

/**
 * The Docs tab runs the decided sections (a plain heading over collapsible groups); the Changelog
 * and API reference tabs match their group's `root` and show only its rows.
 */
export const documentationSidebar: SidebarItemConfig[] = [
  ...sidebarSections
    .map(({ label, root, groups }) =>
      label === undefined
        ? groups.map(docsGroup)
        : [
            {
              label,
              ...(root ? { root } : {}),
              display: "flat" as const,
              items: groups.map(docsGroup),
            },
          ],
    )
    .flat(),
  // The changelog's oldest entry leads on to the reference, so no entry is a dead end.
  { ...(catalogItem("docs/changelog") as SidebarGroup), display: "flat" },
  {
    ...(catalogItem("docs/api") as SidebarGroup),
    display: "flat",
    items: [
      ...referencePages.filter((page) => !isCoreReference(page)),
      "/docs/errors",
      {
        label: "Core packages",
        icon: "package",
        display: "flat",
        items: referencePages.filter(isCoreReference),
      },
      { ...(catalogItem("docs/api/integrations") as SidebarGroup), display: "flat" },
    ],
  },
];

/** Emits ordered navigation without a second tree; a moved group's gone folder gets no row.
 * @param emit - Owned output writer/checker. @returns Completion after all metadata. */
export async function emitNavigation(emit: Emit): Promise<void> {
  const kept = (path: string) => !movedGroups[path] || existsSync(resolve(content, path));
  for (const { directory, ...meta } of groups) {
    const pages = meta.pages.filter((page) => kept(`${directory}/${page}`));
    // The Build navigation group lists moved folders only; once they are all gone it has no folder.
    if (pages.length === 0 && !existsSync(resolve(content, directory))) continue;
    await emit(
      `${directory}/meta.ts`,
      `// Generated by apps/docs/scripts/generate.ts. Do not edit.\nimport { defineMeta } from "blume";\nexport default defineMeta(${JSON.stringify({ ...meta, pages })});\n`,
    );
  }
}
