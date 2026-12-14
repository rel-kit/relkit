/**
 * Lists every export path of `packages/relkit/package.json` with the files that import or name it,
 * grouped by area: generated code, RelKit packages, integrations, templates, examples, docs, and
 * repository tests and scripts. Prints Markdown; `--full` lists every importer instead of a sample.
 * Run from the repository root: `bun scripts/export-importers.ts [--full]`.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as ts from "relkit-typescript";
import type {
  ExportImporters,
  FileSpecifiers,
  ImporterArea,
  RenderOptions,
  SpecifierOptions,
} from "./export-importers.types.js";

/** Areas whose importers keep a path alive; `tests` is shown but does not count. */
export const productAreas: readonly ImporterArea[] = [
  "generated",
  "packages",
  "integrations",
  "templates",
  "examples",
  "docs",
];

const allAreas: readonly ImporterArea[] = [...productAreas, "tests"];
/** Generated inventories that name every path, so they import none. */
const inventories = new Set(["apps/docs/content/docs/api/public.mdx"]);
/** Copies of files counted elsewhere: docs snippets and an application's generated output. */
const copies = /(?:^apps\/docs\/content\/_snippets\/|\/\.relkit\/)/u;
const textFile = /\.(?:[cm]?[jt]sx?|mdx?|astro)$/u;
const quoted = /(["'`])(relkit(?:\/[\w.\-/]+)?)\1/gu;
/** Source roots scanned, each with its area when the file's own imports are read. */
const roots: readonly { path: string; area: ImporterArea }[] = [
  { path: "packages", area: "packages" },
  { path: "apps/inspector", area: "packages" },
  { path: "integrations/packages", area: "integrations" },
  { path: "templates", area: "templates" },
  { path: "examples", area: "examples" },
  { path: "apps/docs", area: "docs" },
  { path: ".agents/skills/relkit", area: "docs" },
  { path: "tests", area: "tests" },
  { path: "scripts", area: "tests" },
];

/**
 * Picks the area for one file under a root: tests of packages and integrations count as tests,
 * the docs site's own scripts and tests are tooling.
 * @param file - Repository-relative path. @param rootArea - The area of its root.
 * @returns The file's area.
 */
function areaOf(file: string, rootArea: ImporterArea): ImporterArea {
  if (/^(?:packages|integrations\/packages)\/[^/]+\/(?:tests|scripts)\//u.test(file))
    return "tests";
  if (/^apps\/docs\/(?:scripts|tests|browser|evals)\//u.test(file)) return "tests";
  if (/^packages\/[^/]+\/docs\//u.test(file)) return "docs";
  return rootArea;
}

/**
 * Says whether a quoted path in a RelKit package that is not one of the file's own imports is code
 * the CLI or creator writes into an application. Migration rules and check probes name paths to
 * find them, so they stay with the packages.
 * @param file - Repository-relative path. @returns `true` for code generators.
 */
function writesCode(file: string): boolean {
  if (!/^packages\/(?:cli|create-relkit)\/src\//u.test(file)) return false;
  return !/\/(?:migration|compiler\/check-probes|rename|editor)\//u.test(file);
}

/**
 * Lists the text files Git tracks or would track under a root, so build output, ignored copies and
 * dependencies are left out.
 * @param repository - Repository root. @param root - Repository-relative directory.
 * @returns Repository-relative paths that exist in the working tree.
 */
function filesUnder(repository: string, root: string): string[] {
  const output = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "--", root],
    { cwd: repository, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  return output
    .split("\n")
    .filter((file) => textFile.test(file) && !inventories.has(file) && !copies.test(file))
    .filter((file) => existsSync(join(repository, file)));
}

/**
 * Counts how often each `relkit` specifier appears in one file, as a real import and in total.
 * @param text - File contents. @param options - Whether the file is JavaScript or TypeScript.
 * @returns Import and mention counts per specifier.
 */
export function specifiersOf(text: string, options: SpecifierOptions): FileSpecifiers {
  const imports = new Map<string, number>();
  const mentions = new Map<string, number>();
  for (const match of text.matchAll(quoted))
    mentions.set(match[2]!, (mentions.get(match[2]!) ?? 0) + 1);
  if (options.script)
    for (const file of ts.preProcessFile(text, true, true).importedFiles)
      if (mentions.has(file.fileName))
        imports.set(file.fileName, (imports.get(file.fileName) ?? 0) + 1);
  return { imports, mentions };
}

/**
 * Reads the export keys of a package manifest, checking that it has an export map.
 * @param text - The manifest's JSON. @returns Its export keys, in order.
 * @throws Error When the manifest has no export map object.
 */
function exportKeys(text: string): string[] {
  // JSON.parse gives no type; the shape is checked on the next line before any use.
  const manifest: { readonly exports?: object | null } = JSON.parse(text);
  if (typeof manifest.exports !== "object" || manifest.exports === null)
    throw new Error("packages/relkit/package.json has no export map.");
  return Object.keys(manifest.exports);
}

/**
 * Starts the importers of one path: an empty set per area.
 * @returns Importers with no file.
 */
function noImporters(): ExportImporters {
  return {
    generated: new Set(),
    packages: new Set(),
    integrations: new Set(),
    templates: new Set(),
    examples: new Set(),
    docs: new Set(),
    tests: new Set(),
  };
}

/**
 * Reads the export map and finds every file that imports or names each path.
 * @param repository - Repository root. @returns Importers per export key, in export-map order.
 */
export function exportImporters(repository: string): Map<string, ExportImporters> {
  const keys = exportKeys(readFileSync(join(repository, "packages/relkit/package.json"), "utf8"));
  const result = new Map<string, ExportImporters>();
  for (const key of keys) result.set(key, noImporters());
  for (const root of roots)
    for (const file of filesUnder(repository, root.path)) {
      const area = areaOf(file, root.area);
      const { imports, mentions } = specifiersOf(readFileSync(join(repository, file), "utf8"), {
        script: /\.[cm]?[jt]sx?$/u.test(file),
      });
      for (const [specifier, count] of mentions) {
        const importers = result.get(specifier === "relkit" ? "." : `.${specifier.slice(6)}`);
        if (!importers) continue;
        const imported = imports.get(specifier) ?? 0;
        if (imported > 0) importers[area].add(file);
        if (count > imported)
          importers[area === "packages" && writesCode(file) ? "generated" : area].add(file);
      }
    }
  return result;
}

/**
 * Renders the importer table, the paths with no product importer, and the importers per path.
 * @param importers - Result of {@link exportImporters}. @param options - Whether to list every file.
 * @returns Markdown.
 */
export function renderExportImporters(
  importers: Map<string, ExportImporters>,
  options: RenderOptions,
): string {
  const specifier = (key: string) => (key === "." ? "relkit" : `relkit${key.slice(1)}`);
  const lines = [
    `| Path | ${allAreas.join(" | ")} |`,
    `| --- |${allAreas.map(() => " ---: |").join("")}`,
  ];
  for (const [key, areas] of importers)
    lines.push(
      `| \`${specifier(key)}\` | ${allAreas.map((area) => areas[area].size).join(" | ")} |`,
    );
  const unused = [...importers].filter(([, areas]) =>
    productAreas.every((area) => areas[area].size === 0),
  );
  lines.push("", "Paths with no importer outside tests and scripts:", "");
  for (const [key, areas] of unused)
    lines.push(
      `- \`${specifier(key)}\`${areas.tests.size > 0 ? ` (tests and scripts: ${areas.tests.size})` : ""}`,
    );
  if (unused.length === 0) lines.push("- none");
  lines.push("", "Importers per path:", "");
  for (const [key, areas] of importers) {
    lines.push(`- \`${specifier(key)}\``);
    for (const area of allAreas) {
      const files = [...areas[area]].sort();
      if (files.length === 0) continue;
      const shown = options.full ? files : files.slice(0, 5);
      const rest = files.length - shown.length;
      lines.push(
        `  - ${area}: ${shown.map((file) => `\`${file}\``).join(", ")}${rest > 0 ? `, and ${rest} more` : ""}`,
      );
    }
  }
  return lines.join("\n");
}

if (import.meta.main) {
  const repository = resolve(import.meta.dir, "..");
  console.log(
    renderExportImporters(exportImporters(repository), { full: process.argv.includes("--full") }),
  );
}
