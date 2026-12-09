/** Builds `/docs/api/llms.txt`: every reference page with its summary, nested by index and subpath. */
import { metaDescription } from "blume/core/manifest.ts";
import type { PageRecord } from "blume/core/types.ts";

const apiRoot = "/docs/api";
/** Pages of the reference, read from the sidebar scan; the shape `build-llms.ts` reads. */
interface ApiSource {
  readonly pages: ReadonlyMap<string, PageRecord>;
  readonly site: string;
  readonly title: string;
}

/** Route of the nested index itself, which is not part of the listing. */
export const apiIndexRoute = `${apiRoot}/llms`;

/** Renders one page as a list line that links its Markdown form.
 * @param source - Site URL. @param page - Page record. @returns The line. */
function line(source: ApiSource, page: PageRecord): string {
  const description = metaDescription(page);
  const title = page.title.replace(/[[\]]/gu, "");
  return `- [${title}](${source.site}${page.route}.md)${description ? `: ${description}` : ""}`;
}

/** Builds the nested reference index.
 * @param source - Pages and site URL. @param order - Routes in sidebar order, which ranks the top level.
 * @returns The file content: a section per subpath, its index first, then one line per symbol or command. */
export function renderApiIndex(source: ApiSource, order: readonly string[]): string {
  const routes = [...source.pages.keys()].filter(
    (route) => route.startsWith(`${apiRoot}/`) && route !== apiIndexRoute,
  );
  const known = new Set(routes);
  // A folder without its own page, such as the integrations folder, passes its pages up a level.
  const parentOf = (route: string): string => {
    const parent = route.slice(0, route.lastIndexOf("/"));
    return parent === apiRoot || known.has(parent) ? parent : parentOf(parent);
  };
  const children = new Map<string, string[]>();
  for (const route of routes)
    children.set(parentOf(route), [...(children.get(parentOf(route)) ?? []), route]);
  const rank = (route: string) => {
    const at = order.indexOf(route);
    return at === -1 ? order.length : at;
  };
  const sorted = (list: readonly string[] = []) =>
    [...list].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const section = (route: string, depth: number): string[] => {
    const page = source.pages.get(route)!;
    const below = sorted(children.get(route));
    const [leaves, groups] = [
      below.filter((child) => !children.has(child)),
      below.filter((child) => children.has(child)),
    ];
    return [
      `${"#".repeat(Math.min(depth, 6))} ${page.title}`,
      [line(source, page), ...leaves.map((child) => line(source, source.pages.get(child)!))].join(
        "\n",
      ),
      ...groups.flatMap((child) => section(child, depth + 1)),
    ];
  };
  const top = sorted(children.get(apiRoot));
  const overview = source.pages.get(apiRoot);
  const standalone = top.filter((route) => !children.has(route));
  const blocks = [
    `# ${source.title} API reference`,
    "> Every reference page: the public API of each `relkit` subpath and integration package, one page per export, plus the CLI commands, the configuration file and the Inspector protocol. Each link returns one page as Markdown.",
    ...(overview || standalone.length
      ? [
          "## Overview",
          [
            ...(overview ? [line(source, overview)] : []),
            ...standalone.map((route) => line(source, source.pages.get(route)!)),
          ].join("\n"),
        ]
      : []),
    ...top.filter((route) => children.has(route)).flatMap((route) => section(route, 2)),
  ];
  return `${blocks.join("\n\n")}\n`;
}
