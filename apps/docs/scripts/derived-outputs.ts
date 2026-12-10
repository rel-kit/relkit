/**
 * Renders the agent surfaces that are built from documentation pages: the app skill's reference
 * files and the READMEs of packages that have none. `data/derived-outputs.json` names the pages each
 * output comes from. Producers return text; this boundary formats it, writes or checks the files, and
 * keeps the template copies of the skill in step.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { format } from "prettier";
import {
  absoluteLinks,
  assertNoJsx,
  generatedHeader,
  generatedMarker,
  openPageSource,
  sectionName,
  shiftHeadings,
  type PageSource,
  type RenderedPage,
} from "./page-markdown.js";
import { renderReadme, type ReadmeSpec } from "./readme-template.js";

/** The root sync script's API; loaded by path because the docs workspace owns no import of it. */
interface SkillSync {
  readonly APP_SKILL_SOURCE: string;
  checkCopies(root: string): string[];
  syncCopies(root: string): void;
}

/** @param root - Repository root. @returns The app-skill sync module. */
const loadSkillSync = async (root: string): Promise<SkillSync> =>
  (await import(resolve(root, "scripts/sync-app-skill.ts"))) as SkillSync;

/** One page of an output, and the sections it contributes. */
interface PageEntry {
  readonly route: string;
  readonly sections?: readonly string[];
  readonly intro?: boolean;
}

/** The mapping file. */
interface Mapping {
  readonly omit: readonly string[];
  readonly skillReferences: Record<string, { title: string; pages: readonly PageEntry[] }>;
  readonly packageReadmes: Record<string, ReadmeSpec>;
}

/** A file this step owns: its repository-relative path and exact bytes. */
export interface DerivedFile {
  readonly path: string;
  readonly text: string;
}

/**
 * Keeps the mapped sections of a page, failing when a mapped heading no longer exists.
 * @param page - Rendered page. @param entry - Its mapping. @param omit - Headings dropped by default.
 * @returns The page's Markdown under a second-level title, headings moved down one level.
 */
function selectPage(page: RenderedPage, entry: PageEntry, omit: readonly string[]): string {
  const known = new Set(page.sections.map((section) => sectionName(section.heading)));
  for (const name of entry.sections ?? [])
    if (!known.has(name))
      throw new Error(`${page.route} has no section "${name}"; update data/derived-outputs.json.`);
  const kept = page.sections.filter((section) => {
    const name = sectionName(section.heading);
    return entry.sections ? entry.sections.includes(name) : !omit.includes(name);
  });
  const parts = [`## ${page.title}`];
  if (entry.intro !== false && page.intro !== "") parts.push(shiftHeadings(page.intro, 1));
  for (const section of kept)
    parts.push(`### ${sectionName(section.heading)}`, shiftHeadings(section.body, 1));
  return parts.join("\n\n");
}

/**
 * Renders one skill reference from its mapped pages.
 * @param file - Reference file name. @param spec - Its mapping. @param mapping - Whole mapping.
 * @param source - Page source. @returns The reference text, unformatted.
 */
function renderReference(
  file: string,
  spec: Mapping["skillReferences"][string],
  mapping: Mapping,
  source: PageSource,
): string {
  const pages = spec.pages.map((entry) => source.page(entry.route));
  const links = pages.map((page) => `- [${page.title}](${source.site}${page.route})`);
  const body = spec.pages.map((entry, index) => {
    const page = pages[index]!;
    const text = absoluteLinks(selectPage(page, entry, mapping.omit), source.site, page.route);
    assertNoJsx(text, `${file} from ${page.route}`);
    return text;
  });
  return [
    generatedHeader,
    `# ${spec.title}`,
    "A quick reference generated from these pages of the RelKit docs. The docs are authoritative; read the page when this summary is not enough.",
    links.join("\n"),
    ...body,
  ].join("\n\n");
}

/**
 * Formats Markdown the way the repository's Prettier run does.
 * @param text - Markdown. @returns The formatted text.
 */
const markdown = (text: string): Promise<string> =>
  format(text, { parser: "markdown", printWidth: 100, proseWrap: "preserve" });

/**
 * Renders every derived output.
 * @param root - Repository root. @param docs - The `apps/docs` directory.
 * @param source - Page source, opened once for all outputs. @returns The files, by repository path.
 */
export async function renderDerivedOutputs(
  root: string,
  docs: string,
  source: PageSource,
): Promise<DerivedFile[]> {
  const mapping = JSON.parse(
    await readFile(resolve(docs, "data/derived-outputs.json"), "utf8"),
  ) as Mapping;
  const files: DerivedFile[] = [];
  const { APP_SKILL_SOURCE } = await loadSkillSync(root);
  for (const [file, spec] of Object.entries(mapping.skillReferences))
    files.push({
      path: `${APP_SKILL_SOURCE}/references/${file}`,
      text: await markdown(renderReference(file, spec, mapping, source)),
    });
  for (const [directory, spec] of Object.entries(mapping.packageReadmes)) {
    const path = `${directory}/README.md`;
    const existing = existsSync(join(root, path)) ? await readFile(join(root, path), "utf8") : "";
    if (existing !== "" && !existing.includes(generatedMarker))
      throw new Error(`${path} is hand-written; remove it from data/derived-outputs.json.`);
    files.push({ path, text: await markdown(await renderReadme(root, directory, spec, source)) });
  }
  return files;
}

/**
 * Writes the derived outputs and syncs the skill into the templates, or in check mode fails when
 * any output or template copy differs.
 * @param root - Repository root. @param docs - The `apps/docs` directory.
 * @param checkOnly - Whether to only compare. @returns Completion after every file matches.
 */
export async function generateDerivedOutputs(
  root: string,
  docs: string,
  checkOnly: boolean,
): Promise<void> {
  const files = await renderDerivedOutputs(root, docs, await openPageSource(docs));
  for (const { path, text } of files) {
    const destination = resolve(root, path);
    const current = await readFile(destination, "utf8").catch(() => undefined);
    if (checkOnly) {
      if (current !== text) throw new Error(`Generated output is stale: ${path}`);
    } else if (current !== text) {
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, text);
      console.log(`generated ${relative(root, destination)}`);
    }
  }
  const { checkCopies, syncCopies } = await loadSkillSync(root);
  if (checkOnly) {
    const stale = checkCopies(root);
    if (stale.length > 0)
      throw new Error(
        `Template skill copies are stale; run bun run generate.\n${stale.join("\n")}`,
      );
  } else syncCopies(root);
}
