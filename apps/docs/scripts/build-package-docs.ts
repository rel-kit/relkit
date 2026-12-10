/**
 * Copies the built Markdown twins into the `relkit` package's `docs/` directory, so the docs an
 * agent reads match the installed version. Release-time only: `scripts/release-check.ts` runs it
 * after the docs build. Run `blume build`, `build-llms.ts` and `build-markdown.ts` first.
 *
 * Usage: `bun run scripts/build-package-docs.ts --out <dir> [--api]`
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { PageRecord } from "blume/core/types.ts";
import {
  canonicalSite,
  packagePath,
  rewritePackageLinks,
  type LinkCounts,
  type PackageDocsLinks,
} from "../lib/package-docs.js";
import { type LlmsSource, pagesOf, readLlmsSource, renderGroup, section } from "./build-llms.js";
import { indexLine, segments } from "./build-markdown.js";

const root = resolve(import.meta.dir, "..");

/** Sidebar sections that ship in the package: a group's overview route, or its label. The Basics
 * section links `/docs/build` and Develop and ship links `/docs/operate`; About stays out. */
const sections = [
  "Getting started",
  "/docs/build",
  "Digging deeper",
  "/docs/operate",
  "/guides",
  "/guides/upgrade",
];
const errorsRoute = "/docs/errors";
const referenceRoute = "/docs/api";

/**
 * Lists the pages that ship: the bundled sections with their unlisted subpages, the error pages and,
 * with `api`, the API reference. @param source - Sidebar and pages.
 * @param api - Whether to ship the API reference. @returns Page records by route.
 */
export function bundledPages(source: LlmsSource, api: boolean): Map<string, PageRecord> {
  const groups = [...sections, ...(api ? [referenceRoute] : [])].map((route) =>
    section(source, route),
  );
  const prefixes = [errorsRoute, ...groups.flatMap((group) => (group.route ? [group.route] : []))];
  const pages = new Map(
    groups.flatMap((group) => pagesOf(source, group)).map((page) => [page.route, page]),
  );
  for (const page of source.pages.values())
    if (prefixes.some((prefix) => page.route === prefix || page.route.startsWith(`${prefix}/`)))
      pages.set(page.route, page);
  return pages;
}

/**
 * Builds the package's `llms.txt`: one relative link per bundled page, by sidebar section.
 * @param source - Sidebar and pages, with an empty site so links are site paths.
 * @param api - Whether the API reference ships. @returns The index, links still site-absolute.
 */
export function renderPackageIndex(source: LlmsSource, api: boolean): string {
  const errors = source.pages.get(errorsRoute);
  if (!errors) throw new Error(`Missing page ${errorsRoute}`);
  const reference = api
    ? renderGroup(source, section(source, referenceRoute), 2)
    : [
        "## Reference",
        `- [API reference index](${canonicalSite}/docs/api/llms.txt): every reference page with its ` +
          "summary, on the site. The API reference is not in this package.",
      ];
  const blocks = [
    `# ${source.title}`,
    `> ${source.description}`,
    "This is the RelKit documentation for the version of `relkit` installed next to this file. " +
      "Each link below is a Markdown page in this directory. Links to pages that are not in the " +
      `package point to ${canonicalSite}.`,
    ...sections.flatMap((route) => renderGroup(source, section(source, route), 2)),
    "## Error codes",
    `- [Error codes](${errorsRoute}.md): Each \`RELKIT_*\` code has its own page in \`errors/\`: ` +
      "lowercase the code and replace underscores with hyphens, as in `errors/relkit-schema-unavailable.md`.",
    ...reference,
  ];
  return `${blocks.join("\n\n")}\n`;
}

/**
 * Writes the bundled tree into `out`. It does not delete files already there; the release step
 * removes the git-ignored output first.
 * @param out - Target directory. @param api - Whether to ship the API reference.
 * @returns Page count and link counts.
 */
export async function buildPackageDocs(
  out: string,
  api: boolean,
): Promise<{ pages: number; counts: LinkCounts }> {
  const dist = resolve(root, "dist");
  if (!existsSync(resolve(dist, "llms.txt")))
    throw new Error("Run `bun run build` in apps/docs first: dist/llms.txt is missing.");
  const source = { ...(await readLlmsSource()), site: "" };
  const pages = bundledPages(source, api);
  const redirects = JSON.parse(readFileSync(resolve(root, "redirects.json"), "utf8")) as {
    from: string;
    to: string;
  }[];
  const links: PackageDocsLinks = {
    bundled: new Set(pages.keys()),
    redirects: new Map(redirects.map((entry) => [entry.from, entry.to])),
    origins: [canonicalSite],
  };
  const counts: LinkCounts = { relative: 0, site: 0 };
  const seen = new Set<string>();
  for (const route of pages.keys()) {
    const file = packagePath(route);
    if (seen.has(file)) throw new Error(`Two pages map to docs/${file}`);
    seen.add(file);
    const twin = resolve(dist, `.${route}.md`);
    if (!existsSync(twin)) throw new Error(`Missing Markdown twin for ${route}`);
    const markdown = readFileSync(twin, "utf8").replace(
      indexLine(canonicalSite),
      `Documentation index: [llms.txt](${canonicalSite}/llms.txt)`,
    );
    const target = resolve(out, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, rewritePackageLinks(segments(markdown), file, links, counts));
  }
  const index = renderPackageIndex(source, api);
  writeFileSync(
    resolve(out, "llms.txt"),
    rewritePackageLinks(segments(index), "llms.txt", links, counts),
  );
  return { pages: pages.size, counts };
}

if (import.meta.main) {
  const at = process.argv.indexOf("--out");
  const out = at === -1 ? undefined : process.argv[at + 1];
  if (out === undefined) throw new Error("Usage: build-package-docs.ts --out <dir> [--api]");
  const result = await buildPackageDocs(resolve(out), process.argv.includes("--api"));
  console.log(
    `Wrote ${result.pages} pages and llms.txt to ${out}: ${result.counts.relative} relative links, ` +
      `${result.counts.site} links to ${canonicalSite}.`,
  );
}
