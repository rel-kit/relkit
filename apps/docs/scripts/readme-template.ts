/**
 * The README template for published packages that have none: the package name, one paragraph from
 * the docs page that introduces the capability, the install command, one minimal example read from a
 * tested source file, and a link to that page. Packages with a hand-written README are not mapped.
 */
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { absoluteLinks, generatedHeader, type PageSource } from "./page-markdown.js";
import { sourceRegion } from "./source-snippets.js";

/** What the mapping file says about one package's README. */
export interface ReadmeSpec {
  /** The docs page that introduces the capability; its first paragraph is the description. */
  readonly page: string;
  /** Name of a generated installation snippet whose first `bun add` line is the install command. */
  readonly install?: string;
  /** An install command to use as written, for a package that is not added with `bun add`. */
  readonly command?: string;
  /** The example: a file in the repository, optionally `file#region`, and a caption. */
  readonly example: { readonly source: string; readonly title: string };
}

const languages: Record<string, string> = { ".ts": "ts", ".tsx": "tsx", ".json": "json" };

/**
 * Reads the install command from a generated installation snippet, without version pins.
 * @param root - Repository root. @param name - Snippet name. @returns The `bun add` line.
 */
async function installCommand(root: string, name: string): Promise<string> {
  const snippet = await readFile(
    join(root, `apps/docs/content/_snippets/generated/installations/${name}.mdx`),
    "utf8",
  );
  const line = /^bun add .+$/mu.exec(snippet)?.[0];
  if (line === undefined) throw new Error(`Installation snippet ${name} has no bun add line.`);
  return line.replace(/(\S)@\d\S*/gu, "$1");
}

/**
 * Renders one README.
 * @param root - Repository root. @param directory - Package directory, relative to the root.
 * @param spec - Its mapping. @param source - Page source. @returns The README text, unformatted.
 */
export async function renderReadme(
  root: string,
  directory: string,
  spec: ReadmeSpec,
  source: PageSource,
): Promise<string> {
  const manifest = JSON.parse(await readFile(join(root, directory, "package.json"), "utf8")) as {
    readonly name: string;
  };
  const page = source.page(spec.page);
  const paragraph = absoluteLinks(page.intro.split("\n\n")[0] ?? "", source.site, page.route);
  if (paragraph === "") throw new Error(`${spec.page} has no introduction to describe a package.`);
  const command = spec.command ?? (await installCommand(root, spec.install ?? ""));
  const [file = "", region] = spec.example.source.split("#");
  const code = sourceRegion(await readFile(join(root, file), "utf8"), region);
  const language = languages[extname(file)] ?? "";
  return [
    generatedHeader,
    `# ${manifest.name}`,
    paragraph,
    `\`\`\`sh\n${command}\n\`\`\``,
    `${spec.example.title}:`,
    `\`\`\`${language}\n${code.trimEnd()}\n\`\`\``,
    `Read the guide: [${page.title}](${source.site}${page.route}).`,
  ].join("\n\n");
}
