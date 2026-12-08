/**
 * Reads which Blume components a page uses and which content shapes on it have a component
 * built for them: the rules live in `page-templates/components.md`.
 */

/** Content shapes a page holds in plain Markdown that a component fits better. */
export const componentCandidates = ["type-table", "code-group", "tree", "diff"] as const;

/** One candidate kind. */
export type ComponentCandidate = (typeof componentCandidates)[number];

/** One component element in a page, with the offsets of its tags in the masked source. */
export interface ComponentElement {
  readonly name: string;
  readonly attributes: string;
  readonly start: number;
  readonly innerStart: number;
  readonly innerEnd: number;
  readonly children: ComponentElement[];
}

/** A fenced code block or a source include, which renders as one. */
interface CodeBlock {
  readonly start: number;
  readonly end: number;
  readonly lang: string;
  readonly label: string;
  readonly body: string;
}

const FENCE = /^([ \t]*)(```+|~~~+)([^\n]*)\n([\s\S]*?)^[ \t]*\2[ \t]*$/gmu;
const SOURCE_INCLUDE = /<include\b([^>]*\bsource=[^>]*)>[\s\S]*?<\/include>/gu;
const TAG =
  /<(\/?)([A-Z][A-Za-z]*(?:\.[A-Z][A-Za-z]*)?)\b((?:"[^"]*"|'[^']*'|\{[^}]*\}|[^>])*?)(\/?)>/gu;
const FAMILIES: readonly (readonly string[])[] = [
  ["ts", "tsx", "js", "jsx", "mts", "cts", "typescript", "javascript"],
  ["sh", "bash", "zsh", "shell", "console"],
];

function blank(text: string): string {
  return text.replace(/[^\n]/gu, " ");
}

/**
 * Lists the code blocks of a page: fences and source includes.
 * @param source - Page source.
 * @returns Blocks in page order.
 */
function codeBlocks(source: string): CodeBlock[] {
  const blocks: CodeBlock[] = [];
  for (const match of source.matchAll(FENCE)) {
    const info = match[3]!.trim();
    const lang = /^[\w+-]*/u.exec(info)?.[0] ?? "";
    blocks.push({
      start: match.index,
      end: match.index + match[0].length,
      lang,
      label: info.slice(lang.length),
      body: match[4]!,
    });
  }
  const fenced = source.replace(FENCE, blank);
  for (const match of fenced.matchAll(SOURCE_INCLUDE)) {
    const attributes = match[1]!;
    blocks.push({
      start: match.index,
      end: match.index + match[0].length,
      lang: /\blang="([^"]*)"/u.exec(attributes)?.[1] ?? "",
      label: /\bmeta='([^']*)'/u.exec(attributes)?.[1] ?? "",
      body: "",
    });
  }
  return blocks.sort((left, right) => left.start - right.start);
}

/**
 * Blanks code so that tags and tables inside it are not read as page structure.
 * @param source - Page source.
 * @returns Source of the same length with fences, source includes and inline code blanked.
 */
export function maskCode(source: string): string {
  return source
    .replace(FENCE, blank)
    .replace(SOURCE_INCLUDE, blank)
    .replace(/\{\/\*[\s\S]*?\*\/\}/gu, blank)
    .replace(/`[^`\n]*`/gu, blank);
}

/**
 * Parses the component elements of a page into a tree.
 * @param source - Page source.
 * @returns Top-level elements, each with its nested elements.
 */
export function componentTree(source: string): ComponentElement[] {
  const masked = maskCode(source);
  const roots: ComponentElement[] = [];
  const open: { innerEnd: number; name: string; children: ComponentElement[] }[] = [];
  for (const match of masked.matchAll(TAG)) {
    const [text, closing, name, , selfClosing] = match as unknown as string[];
    const siblings = open.at(-1)?.children ?? roots;
    if (closing === "/") {
      const at = open.map((element) => element.name).lastIndexOf(name!);
      if (at === -1) continue;
      open[at]!.innerEnd = match.index;
      open.length = at;
      continue;
    }
    const element = {
      name: name!,
      attributes: source.slice(match.index + 1 + name!.length, match.index + text!.length - 1),
      start: match.index,
      innerStart: match.index + text!.length,
      innerEnd: match.index + text!.length,
      children: [] as ComponentElement[],
    };
    siblings.push(element);
    if (selfClosing !== "/") open.push(element);
  }
  return roots;
}

/**
 * Walks a component tree depth first.
 * @param elements - Elements to walk.
 * @returns Every element, parents before children.
 */
export function flatten(elements: readonly ComponentElement[]): ComponentElement[] {
  return elements.flatMap((element) => [element, ...flatten(element.children)]);
}

/**
 * Names the components a page uses. A `:::` directive counts as the `Callout` it renders.
 * @param source - Page source.
 * @returns Sorted component names, each once.
 */
export function componentsUsed(source: string): string[] {
  const names = new Set(flatten(componentTree(source)).map((element) => element.name));
  if (/^:::[a-z]+/mu.test(maskCode(source))) names.add("Callout");
  return [...names].sort();
}

/** The file a code block is labelled with, such as `src/routes/orders.route.ts`. */
function labelledFile(block: CodeBlock): string {
  return /title="([^"\s]+\.[a-z]{1,5})\b/u.exec(block.label)?.[1] ?? "";
}

function family(lang: string): string {
  return FAMILIES.find((names) => names.includes(lang))?.[0] ?? lang;
}

function inside(elements: readonly ComponentElement[], names: readonly string[], at: number) {
  return elements.some(
    (element) => names.includes(element.name) && element.start < at && at < element.innerEnd,
  );
}

/**
 * Counts the content shapes on a page that a component fits better than what the page uses.
 * - `type-table`: a pipe table with a type column and a default column.
 * - `code-group`: adjacent code blocks in one language family, outside `CodeGroup`.
 * - `tree`: a file layout drawn in a code block, or a list of three or more file paths.
 * - `diff`: a block labelled before with a block labelled after, two adjacent blocks labelled
 *   with the same file, or a `diff` fence.
 * @param source - Page source.
 * @returns Count per candidate kind.
 */
export function candidateCounts(source: string): Record<ComponentCandidate, number> {
  const masked = maskCode(source);
  const elements = flatten(componentTree(source));
  const blocks = codeBlocks(source);
  const counts = { "type-table": 0, "code-group": 0, tree: 0, diff: 0 };

  for (const match of masked.matchAll(/^[ \t]*\|(.+)\|[ \t]*\n[ \t]*\|[ \t:|-]+\|[ \t]*$/gmu)) {
    const header = source.slice(match.index, match.index + match[0].indexOf("\n")).toLowerCase();
    const cells = header.split("|").map((cell) => cell.replace(/[`*]/gu, "").trim());
    if (cells.includes("type") && cells.some((cell) => cell.startsWith("default")))
      counts["type-table"] += 1;
  }

  const sameFile = (left: CodeBlock, right: CodeBlock) =>
    labelledFile(left) !== "" &&
    labelledFile(left) === labelledFile(right) &&
    source.slice(left.end, right.start).trim() === "";
  let run = 1;
  for (let index = 1; index <= blocks.length; index += 1) {
    const previous = blocks[index - 1]!;
    const block = blocks[index];
    const adjacent =
      block !== undefined &&
      source.slice(previous.end, block.start).trim() === "" &&
      family(previous.lang) === family(block.lang) &&
      previous.lang !== "" &&
      !sameFile(previous, block) &&
      !inside(elements, ["CodeGroup", "RequestExample", "ResponseExample"], block.start);
    if (adjacent) run += 1;
    else {
      if (run > 1) counts["code-group"] += 1;
      run = 1;
    }
  }

  for (const block of blocks)
    if (/[├└│]/u.test(block.body) || /^(?:[ \t]*[\w.@-]+\/\n){3,}/mu.test(block.body))
      counts.tree += 1;
  const paths = /^(?:[ \t]*[-*] `[\w.@/-]*(?:\/|\.[a-z]{1,5})`[^\n]*\n){3,}/gmu;
  for (const match of source.matchAll(paths))
    if (!inside(elements, ["FileTree"], match.index)) counts.tree += 1;

  const labelled = (word: string) =>
    blocks.filter(
      (block) =>
        new RegExp(`\\b${word}\\b`, "iu").test(block.label) ||
        new RegExp(`\\b${word}\\b[^\\n]{0,40}:?\\s*$`, "iu").test(
          source
            .slice(Math.max(0, block.start - 120), block.start)
            .trimEnd()
            .split("\n")
            .at(-1) ?? "",
        ),
    ).length;
  counts.diff =
    Math.min(labelled("before"), labelled("after")) +
    blocks.filter((block) => block.lang === "diff").length +
    blocks.filter((block, index) => index > 0 && sameFile(blocks[index - 1]!, block)).length;
  return counts;
}

/**
 * Names the candidate kinds a page holds.
 * @param source - Page source.
 * @returns Candidate kinds with a count above zero, in `componentCandidates` order.
 */
export function candidates(source: string): ComponentCandidate[] {
  const counts = candidateCounts(source);
  return componentCandidates.filter((kind) => counts[kind] > 0);
}
