/**
 * `bun run docs:new <type> <path>`: creates a page from its template and registers it in the
 * navigation catalog, the page inventory and the installation coverage, so `bun run check` passes
 * once `bun run generate` has run. Every path is relative to the docs app directory, which tests
 * replace with a temporary copy.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { format } from "prettier";
import { pageUrl } from "./docs-inventory.js";
import { addPageToGroup, addRelation } from "./new-page-catalog.js";
import { type PageType, pageTypes } from "./page-types.js";

/** Where a page lands in the target sitemap, by the folder under `content`. */
const sections: readonly (readonly [RegExp, string])[] = [
  [/^docs\/learn\//u, "Get started"],
  [/^docs\/concepts\//u, "Concepts"],
  [/^docs\/build\//u, "Build"],
  [/^docs\/operate\//u, "Run and operate"],
  [/^docs\/integrations\//u, "Integrations"],
  [/^guides\//u, "Guides"],
];

/** The files a scaffold wrote and the author's next step. */
export interface Scaffold {
  readonly page: string;
  readonly changed: readonly string[];
  readonly todo: string;
}

/**
 * Turns an argument into a page path without `content/` or `.mdx`.
 * @param input - A site path, a content path or a file path.
 * @returns For example `docs/learn/start`.
 */
export function normalizePagePath(input: string): string {
  return input
    .replace(/^\/+/u, "")
    .replace(/^(?:apps\/docs\/)?content\//u, "")
    .replace(/\.mdx$/u, "");
}

const prettify = (file: string, text: string) =>
  format(text, {
    parser: file.endsWith(".json") ? "json" : "typescript",
    printWidth: 100,
    trailingComma: "all",
  });

function targetSection(page: string): string {
  const found = sections.find(([pattern]) => pattern.test(page));
  if (found === undefined)
    throw new Error(
      `${page}: pages go under docs/learn, concepts, build, operate, integrations or guides. API, error and changelog pages are generated, and single pages under docs are listed by hand in scripts/project-pages-catalog.ts.`,
    );
  return found[1];
}

function inventoryRow(page: string, type: string, lines: number): string {
  const url = pageUrl(`content/${page}.mdx`);
  const section = targetSection(page);
  const fields = [`content/${page}.mdx`, url, "TODO title", section, String(lines)];
  fields.push(type, type, "keep", section, url, "", "", "Added with bun run docs:new.", "", "");
  return fields.join(",");
}

function catalogFor(app: string, directory: string, slug: string) {
  const scripts = join(app, "scripts");
  for (const name of readdirSync(scripts).filter((file) => file.endsWith("catalog.ts"))) {
    const file = join(scripts, name);
    const edited = addPageToGroup(readFileSync(file, "utf8"), directory, slug);
    if (edited !== undefined) return { file, edited };
  }
  throw new Error(
    `No catalog under scripts lists "${directory}". Add the group to a catalog first.`,
  );
}

/**
 * Creates one page from its template and registers it everywhere `bun run check` looks.
 * @param app - Docs app directory.
 * @param type - Page type; `reference` is generated and cannot be scaffolded.
 * @param input - Page path, with or without `content/` and `.mdx`.
 * @returns The files written and the author's next step.
 * @throws When the type or path is not allowed, or the page already exists.
 */
export async function scaffoldPage(app: string, type: string, input: string): Promise<Scaffold> {
  const page = normalizePagePath(input);
  if (!(pageTypes as readonly string[]).includes(type) || type === "reference")
    throw new Error(
      `Page type "${type}" cannot be scaffolded. Use one of: ${pageTypes.filter((name) => name !== "reference").join(", ")}.`,
    );
  if (page.split("/").some((part) => !/^[a-z0-9][a-z0-9-]*$/u.test(part)))
    throw new Error(`${page}: use lowercase letters, digits and hyphens in every path segment.`);
  targetSection(page);
  const file = join(app, "content", `${page}.mdx`);
  if (existsSync(file)) throw new Error(`${page}: the page already exists.`);
  const directory = dirname(page);
  const catalog = catalogFor(app, directory, page.slice(directory.length + 1));
  const catalogText = addRelation(catalog.edited, page);
  const template = readFileSync(join(app, "page-templates", `${type}.mdx`), "utf8");
  const body = template
    .replace(/^title: .*$/mu, 'title: "TODO: sentence-case title"')
    .replace(/^description: .*$/mu, 'description: "TODO: one sentence that search shows"')
    .replace(/^type: .*$/mu, `type: ${type}`);
  const coverage = join(app, "scripts/installation-coverage.json");
  const coverageText = readFileSync(coverage, "utf8");
  if (page in (JSON.parse(coverageText) as Record<string, unknown>))
    throw new Error(`${page}: installation coverage already has an entry.`);
  const inventory = join(app, "data/docs-inventory.csv");
  const csv = readFileSync(inventory, "utf8");
  const row = inventoryRow(page, type, body.split("\n").length - 1);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
  writeFileSync(catalog.file, await prettify(catalog.file, catalogText));
  writeFileSync(inventory, `${csv.endsWith("\n") ? csv : `${csv}\n`}${row}\n`);
  // A text edit keeps the file's hand-laid-out entries untouched.
  writeFileSync(
    coverage,
    coverageText.replace(/\s*\}\s*$/u, `,\n  "${page}": ["update", "concept", ""]\n}\n`),
  );
  return {
    page,
    changed: [file, catalog.file, inventory, coverage].map((path) => resolve(path)),
    todo: `Replace the TODO title and description in content/${page}.mdx, follow the ${type} template and delete its comments, then set the title column of its row in data/docs-inventory.csv and run bun run scripts/check-inventory.ts --write-lines.`,
  };
}
