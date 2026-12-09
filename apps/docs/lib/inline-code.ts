/**
 * Finds fenced TypeScript blocks that no test compiles. Code in authored pages comes from a
 * source include of a tested example; a fence in `ts` or `tsx` must carry `illustrative="true"`
 * in its meta, which means the reader should not expect it to compile alone. The marker is a
 * quoted attribute because Blume reads a bare word after the language as the block's title.
 */

/** Fence languages that count as TypeScript. */
const TYPESCRIPT = new Set(["ts", "tsx", "typescript", "mts", "cts"]);

const FENCE = /^([ \t]*)(```+|~~~+)([^\n]*)\n(?:[\s\S]*?^[ \t]*\2[ \t]*$|[\s\S]*$)/gmu;

/** One fenced TypeScript block in a page. */
export interface InlineCodeBlock {
  readonly line: number;
  readonly lang: string;
  readonly illustrative: boolean;
}

/**
 * Lists the fenced TypeScript blocks of a page.
 * @param source - Page source.
 * @returns Blocks in page order, each with its starting line and whether `illustrative` is in its meta.
 */
export function typescriptFences(source: string): InlineCodeBlock[] {
  const blocks: InlineCodeBlock[] = [];
  for (const match of source.matchAll(FENCE)) {
    const info = match[3]!.trim();
    const lang = /^[\w+-]*/u.exec(info)?.[0] ?? "";
    if (!TYPESCRIPT.has(lang.toLowerCase())) continue;
    const meta = info.slice(lang.length);
    blocks.push({
      line: source.slice(0, match.index).split("\n").length,
      lang,
      illustrative: /(?:^|\s)illustrative=(?:"[^"]*"|'[^']*')/u.test(meta),
    });
  }
  return blocks;
}

/**
 * Lists the fenced TypeScript blocks that are not marked `illustrative`. An include is not a
 * fence in the page source, so the blocks it produces never appear here.
 * @param source - Page source.
 * @returns The unmarked blocks in page order.
 */
export function unverifiedCode(source: string): InlineCodeBlock[] {
  return typescriptFences(source).filter((block) => !block.illustrative);
}
