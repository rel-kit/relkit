/** Renders one public API symbol on the reference template: Signature, Throws, Example, Notes, Since. */
import { nextFenceState, type FenceState } from "blume/core/code-fences.ts";
import { entryDescription, trimBlank, type ApiEntry } from "./api-entries.js";
import { referenceSearch } from "./api-search.js";

/** What a symbol page needs beyond its docgen entry. */
export interface SymbolPage {
  readonly entry: ApiEntry;
  readonly title: string;
  readonly summary: string;
  /** Import lines, such as `` `relkit/jobs` `` or `` `relkit/jobs` as `alias` ``. */
  readonly imports: readonly string[];
  /** Index page of the subpath that owns the page, such as `/docs/api/jobs`. */
  readonly index: string;
  /** A maintained repository usage, for a symbol whose JSDoc carries no example. */
  readonly usage: string | undefined;
  /** Error codes that have a page, by code. */
  readonly errors: ReadonlySet<string>;
  /** Formatted signature code by the code docgen printed; a signature missing here stays as printed. */
  readonly formatted: ReadonlyMap<string, string>;
}

const SECTION = /^\*\*(Signature|Example|Throws|See)\*\*$/u;
const SOURCE_LINE = /^\[Source\]\(.+\)$/u;
const FENCED = /^(```\w*\n)([\s\S]*?)\n`{3,}$/u;
const SINCE = /^Since (v\d+\.\d+\.\d+)$/u;

/** Rewrites a captioned example that docgen wraps in a second fence into text above its own fence.
 * Docgen prints `@example caption` followed by a fenced block as an outer `ts` fence that holds the
 * caption and the inner fence, and leaves a stray closing fence behind. No Markdown reader closes
 * those where the author meant, so the caption becomes text and the inner block an ordinary fence.
 * @param body - Entry lines. @returns The lines with each caption outside its code block. */
export function captionedExamples(body: readonly string[]): string[] {
  const output: string[] = [];
  for (let start = 0; start < body.length; start += 1) {
    const line = body[start]!;
    if (!/^`{3,}ts$/u.test(line)) {
      output.push(line);
      continue;
    }
    let open = start + 1;
    while (open < body.length && !body[open]!.startsWith("```")) open += 1;
    let close = open + 1;
    while (close < body.length && !/^`{3,}$/u.test(body[close]!)) close += 1;
    let outer = close + 1;
    while (outer < body.length && body[outer]!.trim() === "") outer += 1;
    if (
      open === start + 1 ||
      !/^```\w+$/u.test(body[open] ?? "") ||
      !/^`{3,}$/u.test(body[outer] ?? "")
    ) {
      output.push(line);
      continue;
    }
    output.push(...trimBlank(body.slice(start + 1, open)), "", ...body.slice(open, close), "```");
    start = outer;
  }
  return output;
}

/** The code of every signature block of an entry and its members, as docgen printed it.
 * @param entry - Entry whose signatures are read. @returns Code without its fences. */
export function signatureSources(entry: ApiEntry): string[] {
  return [entry, ...entry.members].flatMap(({ body }) => {
    const block = trimBlank(sections(body).parts.get("Signature") ?? []).join("\n");
    return [FENCED.exec(block)?.[2]].filter((code): code is string => code !== undefined);
  });
}

/** Replaces the code of a fenced block with its formatted form, when there is one, and closes the
 * fence with three backticks; docgen closes a signature next to a captioned example with four. */
function withFormatted(block: string, formatted: ReadonlyMap<string, string>): string {
  const match = FENCED.exec(block);
  const code = match ? formatted.get(match[2]!) : undefined;
  return match ? `${match[1]}${code ?? match[2]}\n\`\`\`` : block;
}

/** Splits an entry body into its docgen sections, outside code fences.
 * @param lines - Entry lines. @returns Lines by section, plus the source link and version. */
function sections(lines: readonly string[]): {
  parts: Map<string, string[]>;
  source: string | undefined;
  since: string | undefined;
} {
  const body = captionedExamples(lines);
  const parts = new Map<string, string[]>();
  let current = "Description";
  let fence: FenceState = null;
  let source: string | undefined;
  let since: string | undefined;
  for (const line of body) {
    const next = nextFenceState(line, fence);
    const outside = fence === null && next === null;
    fence = next;
    if (outside && SECTION.test(line)) current = SECTION.exec(line)![1]!;
    else if (outside && line.startsWith("#### ")) {
      current = "Example";
      parts.set(current, [...(parts.get(current) ?? []), "", line.replace(/^#### /u, "### ")]);
    } else if (outside && SOURCE_LINE.test(line)) source = line;
    else if (outside && SINCE.test(line)) since = SINCE.exec(line)![1];
    else parts.set(current, [...(parts.get(current) ?? []), line]);
  }
  return { parts, source, since };
}

/** Links each error code that has a page.
 * @param text - Throws text. @param errors - Codes with a page. @returns Linked text. */
function linkErrors(text: string, errors: ReadonlySet<string>): string {
  return text.replace(/(?<![[`/\w])(RELKIT_[A-Z0-9_]+)(?![\w`\]])/gu, (code) =>
    errors.has(code) ? `[${code}](/docs/errors/${code.toLowerCase().replaceAll("_", "-")})` : code,
  );
}

/** Renders a member of a class or interface as a section of its parent's page.
 * @param member - Member entry. @returns A `###` section. */
function memberSection(member: ApiEntry, formatted: ReadonlyMap<string, string>): string {
  const { parts, source } = sections(member.body);
  const text = [
    ...trimBlank(parts.get("Description") ?? []),
    ...(parts.has("Signature")
      ? [withFormatted(trimBlank(parts.get("Signature")!).join("\n"), formatted)]
      : []),
    ...(source ? ["", source] : []),
  ];
  return `### ${member.name}\n\n${text.join("\n").trim()}`;
}

/** Quotes a frontmatter string. @param value - Raw text. @returns A YAML double-quoted scalar. */
export function yamlString(value: string): string {
  return JSON.stringify(value);
}

/** Renders a symbol page; a section appears only when the source fills it.
 * @param page - Entry and page facts. @returns Complete MDX source. */
export function renderSymbolPage(page: SymbolPage): string {
  const { entry, errors } = page;
  const { parts, source, since } = sections(entry.body);
  const block = (name: string) => trimBlank(parts.get(name) ?? []).join("\n");
  const signature = withFormatted(block("Signature"), page.formatted);
  const example = block("Example");
  const throws = block("Throws");
  const see = block("See");
  const kind = entry.kind ? ` ${entry.kind}` : "";
  const body = [
    entryDescription(entry),
    `Import from ${page.imports.join(", ")}. The [subpath index](${page.index}) lists the other exports.`,
    signature ? `## Signature\n\n${signature}${source ? `\n\n${source}` : ""}` : "",
    throws ? `## Throws\n\n${linkErrors(throws, errors)}` : "",
    example
      ? `## Example\n\n${example}`
      : page.usage
        ? `## Example\n\n[A maintained usage in the repository](https://github.com/rel-kit/relkit/blob/main/${page.usage}) shows this${kind} in context.`
        : "",
    see ? `## Notes\n\n${see}` : "",
    entry.members.length
      ? `## Members\n\n${entry.members.map((member) => memberSection(member, page.formatted)).join("\n\n")}`
      : "",
    since ? `## Since\n\n${since}` : "",
  ].filter(Boolean);
  const description = page.summary || `The ${entry.name}${kind} export of ${page.imports[0]}.`;
  return `---\ntitle: ${yamlString(page.title)}\ndescription: ${yamlString(description.replaceAll("\\|", "|").replaceAll("`", ""))}\ntype: reference\n${referenceSearch}\n---\n\n{/* Generated by apps/docs/scripts/generate.ts. Do not edit. */}\n\n${body.join("\n\n")}\n`;
}
