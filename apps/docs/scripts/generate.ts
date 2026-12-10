/**
 * Owns documentation generation and freshness checks for guides, install recipes,
 * CLI and API references. Producers return content; this boundary formats and
 * writes owned files, preserving authored pages and reporting stale outputs.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, relative, resolve } from "node:path";
import { Effect } from "effect";
import { format } from "prettier";
import { getCliHelpModel } from "@relkit/cli/help";
import { renderCliPages } from "./cli-pages.js";
import { apiPackageDefinitions } from "./documentation-catalog.js";
import { renderApi } from "./generate-api.js";
import { generateChangelog } from "./generate-changelog.js";
import { releaseDateSnippet } from "./release-date.js";
import { renderConfigurationReference } from "./generate-configuration.js";
import { generateDerivedOutputs } from "./derived-outputs.js";
import { generateErrorPages } from "./generate-error-pages.js";
import { renderInspectorApiReference } from "./generate-inspector-api.js";
import { generateGuides } from "./generate-guides.js";
import { generateInstallations } from "./generate-installations.js";
import { contentFiles, pruneGenerated } from "./generation-files.js";
import { labsRoutes, maturityTables, roadmapStatus } from "./maturity-table.js";
import { criteriaPage, devLoopBenchmarks, metricsPage } from "./metrics-page.js";
import { frontendSourceIncludes } from "./api-frontend.js";
import { generateSourceSnippets } from "./source-snippets.js";
import { referenceOverview } from "./api-related.js";
import {
  publicApiInventory,
  supportingSources,
  newlyDocumentedSources,
} from "./public-api-inventory.js";
import { publicDirectory } from "./public-api-pages.js";
import { splitReference } from "./api-reference.js";
import { frontmatterValue } from "../lib/page-types.js";
import { referenceSearch } from "./api-search.js";

const root = resolve(import.meta.dir, "../../..");
const content = resolve(import.meta.dir, "../content");
const checkOnly = process.argv.includes("--check");
const expected = new Set<string>();
/** Reference indexes, whose wide tables stay unpadded so each index fits the page size limit. */
const unpadded = new Set<string>();
const apiConcurrency = Number(process.env.RELKIT_DOCGEN_CONCURRENCY ?? "6");
if (!Number.isInteger(apiConcurrency) || apiConcurrency < 1 || apiConcurrency > 6)
  throw new Error("RELKIT_DOCGEN_CONCURRENCY must be an integer from 1 to 6.");
/** Runs every owned producer, or the explicitly selected CLI-only path.
 * @returns Completion after all generated outputs are written or checked.
 */
async function main(): Promise<void> {
  if (process.argv.includes("--snippets-only")) {
    // Writes or checks only the source-include copies, for page edits that share one checkout.
    await generateSourceSnippets(root, await authoredSources(), emit, frontendSourceIncludes());
    return;
  }
  const cliPackage = JSON.parse(
    await readFile(resolve(root, "packages/cli/package.json"), "utf8"),
  ) as { readonly version: string };
  const cliModel = getCliHelpModel(cliPackage.version);
  if (process.argv.includes("--cli-only")) {
    await emitCli(cliModel);
    return;
  }
  await generateGuides(root, content, cliModel, emit);
  await generateInstallations(root, emit);
  await emit("_snippets/generated/api-overview.mdx", referenceOverview());
  await emit("_snippets/generated/maturity.mdx", maturityTables());
  await emit("_snippets/generated/roadmap-status.mdx", roadmapStatus());
  await emit(
    "_snippets/generated/dev-loop-benchmarks.mdx",
    devLoopBenchmarks(resolve(import.meta.dir, "..")),
  );
  await emit("_snippets/generated/metrics.mdx", metricsPage(resolve(import.meta.dir, "..")));
  await emit("_snippets/generated/criteria.mdx", criteriaPage(resolve(import.meta.dir, "..")));
  await emit("_snippets/generated/release-date.mdx", releaseDateSnippet());
  await emit("docs/api/configuration-file.mdx", renderConfigurationReference(root));
  await emit("docs/api/inspector-protocol.mdx", await renderInspectorApiReference());
  await generateErrorPages(root, content, emit);
  await emitCli(cliModel);
  await generateChangelog(emit);
  await generateSourceSnippets(root, await authoredSources(), emit, frontendSourceIncludes());
  if (process.argv.includes("--content-only")) {
    for (const { slug } of apiPackageDefinitions) {
      expected.add(resolve(content, `docs/api/${slug}.mdx`));
      for (const path of await contentFiles(resolve(content, `docs/api/${slug}`)))
        if (path.endsWith(".mdx")) expected.add(path);
    }
    expected.add(resolve(content, "docs/api/public.mdx"));
  } else await generateApis();
  // Read after the API pages, whose `labs` flag comes from their package's tier.
  await emit("_snippets/generated/labs-routes.json", labsRoutes(root));
  await pruneGenerated(content, expected, checkOnly);
  // Skill references and package READMEs read the pages and snippets written above.
  await generateDerivedOutputs(root, resolve(import.meta.dir, ".."), checkOnly);
  console.log(
    checkOnly ? "Generated documentation is current." : "Generated documentation updated.",
  );
}

/** Lists the authored pages and partials whose source includes the generator copies.
 * @returns Absolute paths outside the generated snippet and API trees. */
async function authoredSources(): Promise<string[]> {
  return (await contentFiles(content)).filter(
    (path) =>
      /\.mdx?$/.test(path) &&
      !path.includes("/_snippets/") &&
      !path.includes("/generated/") &&
      !path.includes("/api/"),
  );
}

/** Emits the CLI index and one page per command; the pages link the error pages, so they follow those.
 * @param model - Current CLI help model. @returns Completion after every page is written or checked. */
async function emitCli(model: ReturnType<typeof getCliHelpModel>): Promise<void> {
  unpadded.add("docs/api/cli.mdx");
  for (const [path, page] of await renderCliPages(model, content)) await emit(path, page);
}

/** Runs bounded source API generation, including docgen's executable example checks.
 * @returns Completion after all API references match their source. */
async function generateApis(): Promise<void> {
  const inventory = publicApiInventory(root);
  const pages = new Map<string, string>();
  for (let start = 0; start < apiPackageDefinitions.length; start += apiConcurrency) {
    const results = await Promise.allSettled(
      apiPackageDefinitions.slice(start, start + apiConcurrency).map(async (definition) => {
        const page = await renderApi(
          definition,
          undefined,
          supportingSources(inventory, definition.slug),
          newlyDocumentedSources(inventory, definition.slug),
        );
        pages.set(definition.slug, page);
      }),
    );
    for (const result of results) if (result.status === "rejected") throw result.reason;
  }
  const errors = new Set(
    (await contentFiles(resolve(content, "docs/errors")))
      .map((path) => basename(path, ".mdx").toUpperCase().replaceAll("-", "_"))
      .filter((code) => code.startsWith("RELKIT_")),
  );
  const titles = new Set<string>();
  for (const path of await contentFiles(resolve(content, "docs")))
    if (/\.mdx?$/u.test(path) && !/\/docs\/(?:api|errors)\//u.test(path))
      titles.add(frontmatterValue(await readFile(path, "utf8"), "title") ?? "");
  const { files, dropped } = await splitReference(pages, inventory, errors, titles);
  for (const { slug } of apiPackageDefinitions) unpadded.add(`docs/api/${slug}.mdx`);
  for (const [path, page] of files) await emit(path, page);
  const internal = [...dropped.values()].reduce((total, names) => total + names.length, 0);
  console.log(`API reference: ${files.size} pages; ${internal} entries no export map reaches.`);
  await emit("docs/api/public.mdx", publicDirectory(inventory));
}

/** Formats and writes one owned artifact, or fails on any stale checked bytes.
 * @param path - Output relative to the documentation content root.
 * @param value - Producer-owned Markdown or JSON.
 * @returns Completion after the file matches the deterministic formatter output.
 */
async function emit(path: string, value: string): Promise<void> {
  const destination = resolve(content, path);
  expected.add(destination);
  const options = {
    parser: path.endsWith(".json") ? "json" : path.endsWith(".ts") ? "typescript" : "mdx",
    printWidth: 100,
    semi: true,
    singleQuote: false,
    trailingComma: "all",
    proseWrap: unpadded.has(path) ? "never" : "preserve",
  } as const;
  const formatted = path.startsWith("_snippets/source/")
    ? value
    : await format(await format(value, options), options);
  if (checkOnly) {
    const current = await readFile(destination, "utf8").catch(() => undefined);
    if (current !== formatted)
      throw new Error(`Generated documentation is stale: ${relative(root, destination)}`);
    return;
  }
  await mkdir(resolve(destination, ".."), { recursive: true });
  await writeFile(destination, formatted);
  if (!basename(destination).includes("meta"))
    console.log(`generated ${relative(root, destination)}`);
}

await Effect.runPromise(Effect.tryPromise(main));
