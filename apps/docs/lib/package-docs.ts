/**
 * Turns the site's Markdown twins into the copy that ships in the `relkit` npm package: each page
 * gets a path inside the package's `docs/` directory, and every site-absolute link becomes a
 * relative link when its page ships too, or a `https://relkit.dev` link when it does not.
 */
import { posix } from "node:path";

/** Origin of the published site; links to pages that do not ship point here. */
export const canonicalSite = "https://relkit.dev";

/** Where the bundled pages live inside the package, and how links between them resolve. */
export interface PackageDocsLinks {
  /** Site route of each bundled page, such as `/docs/learn/create-an-app`. */
  readonly bundled: ReadonlySet<string>;
  /** `from` route of each redirect mapped to its `to` path, which may carry an `#anchor`. */
  readonly redirects: ReadonlyMap<string, string>;
  /** Site origins whose links count as site-absolute, such as `https://relkit.dev`. */
  readonly origins: readonly string[];
}

/** Counts of rewritten links, for the bundle report. */
export interface LinkCounts {
  relative: number;
  site: number;
}

/**
 * Maps a site route to its file inside the package's `docs/` directory: `/docs` is `index.md`,
 * `/docs/<path>` is `<path>.md` and any other route keeps its path, as `/guides/ai` is `guides/ai.md`.
 * @param route - Site route without a trailing slash. @returns The path relative to `docs/`.
 */
export function packagePath(route: string): string {
  if (route === "/docs") return "index.md";
  if (route.startsWith("/docs/")) return `${route.slice("/docs/".length)}.md`;
  return `${route.replace(/^\//u, "")}.md`;
}

/**
 * Splits a site path into its route and its `?query#anchor` suffix, dropping a `.md` suffix and a
 * trailing slash. @param path - Site path. @returns Route and suffix.
 */
function splitPath(path: string): { route: string; suffix: string } {
  const cut = path.search(/[?#]/u);
  const base = cut === -1 ? path : path.slice(0, cut);
  const suffix = cut === -1 ? "" : path.slice(cut);
  const route = base.replace(/\.md$/u, "").replace(/(.)\/$/u, "$1");
  return { route, suffix };
}

/**
 * Rewrites one link target, or returns it unchanged when it is not site-absolute.
 * @param target - Link target as written. @param from - Package path of the page holding it.
 * @param links - Bundled routes and redirects. @param counts - Rewrite counts to update.
 * @returns The new target.
 */
export function rewriteTarget(
  target: string,
  from: string,
  links: PackageDocsLinks,
  counts: LinkCounts,
): string {
  const origin = links.origins.find((site) => target === site || target.startsWith(`${site}/`));
  const path = origin === undefined ? target : target.slice(origin.length) || "/";
  if (!path.startsWith("/") || path.startsWith("//")) return target;
  let { route, suffix } = splitPath(path);
  const moved = links.redirects.get(route);
  if (moved !== undefined) {
    const next = splitPath(moved);
    route = next.route;
    if (suffix === "" || (suffix.startsWith("?") && next.suffix.startsWith("#")))
      suffix = next.suffix;
  }
  const file =
    route === "/llms.txt" ? "llms.txt" : links.bundled.has(route) ? packagePath(route) : undefined;
  if (file === undefined) {
    counts.site += 1;
    return `${canonicalSite}${path}`;
  }
  counts.relative += 1;
  const relative = posix.relative(posix.dirname(from), file);
  return `${relative.startsWith(".") ? relative : `./${relative}`}${suffix}`;
}

const inlineLink = /(\]\(\s*<?)([^)\s>]+)/gu;
const definition = /^(\s{0,3}\[[^\]]+\]:\s*<?)(\S+?)(>?)(?=\s|$)/gmu;
const autolink = /<(https?:\/\/[^>\s]+)>/gu;
const attribute = /\b((?:href|src)=")([^"]+)"/gu;

/**
 * Rewrites the links in one prose line, leaving inline code spans as written.
 * @param text - Prose text outside fenced code. @param rewrite - Target rewriter.
 * @returns The rewritten text.
 */
function rewriteProse(text: string, rewrite: (target: string) => string): string {
  return text
    .split(/(`+[^`]*?`+)/u)
    .map((part, index) => {
      if (index % 2 === 1) return part;
      return part
        .replace(inlineLink, (_, open: string, target: string) => `${open}${rewrite(target)}`)
        .replace(definition, (_, open: string, target: string, close: string) => {
          return `${open}${rewrite(target)}${close}`;
        })
        .replace(autolink, (whole, target: string) => {
          const next = rewrite(target);
          return next === target ? whole : `[${target}](${next})`;
        })
        .replace(attribute, (_, open: string, target: string) => `${open}${rewrite(target)}"`);
    })
    .join("");
}

/**
 * Rewrites the site-absolute links of a Markdown page, outside fenced code.
 * @param segments - The page split into prose and fenced-code segments.
 * @param from - Package path of the page. @param links - Bundled routes and redirects.
 * @param counts - Rewrite counts to update. @returns The rewritten page.
 */
export function rewritePackageLinks(
  segments: readonly { code: boolean; lines: string[] }[],
  from: string,
  links: PackageDocsLinks,
  counts: LinkCounts,
): string {
  const rewrite = (target: string) => rewriteTarget(target, from, links, counts);
  return segments
    .map(({ code, lines }) =>
      code ? lines.join("\n") : lines.map((line) => rewriteProse(line, rewrite)).join("\n"),
    )
    .join("\n");
}
