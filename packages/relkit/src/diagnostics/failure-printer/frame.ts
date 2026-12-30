/** Prints the lines of source around a position, with the position marked. */

import type { FailureLocation } from "../failure/index.js";

/** Lines printed before and after the marked one. */
const CONTEXT = 1;

/**
 * Cuts the lines around a position out of a file's text.
 * @param where - The position; without a line there is nothing to mark.
 * @param source - The text of the file.
 * @param color - Whether the marker is red.
 * @returns The numbered lines with a caret under the column, or none.
 */
export function frameLines(
  where: FailureLocation,
  source: string | undefined,
  color = false,
): readonly string[] {
  const lines = source?.split(/\r\n|\r|\n/u) ?? [];
  const marked = where.line;

  if (marked === undefined || marked > lines.length) {
    return [];
  }

  const start = Math.max(1, marked - CONTEXT);
  const end = Math.min(lines.length, marked + CONTEXT);
  const width = String(end).length;

  return lines.slice(start - 1, end).flatMap((content, index) => {
    const number = start + index;
    const line = ` ${number === marked ? ">" : " "} ${String(number).padStart(width)} | ${content}`;

    return number === marked ? [line, caret(where.column ?? 1, content, { width, color })] : [line];
  });
}

/** Marks the column, or the end of the line when the column is past it. */
function caret(
  column: number,
  content: string,
  { width, color }: { readonly width: number; readonly color: boolean },
): string {
  const at = Math.min(Math.max(column, 1), content.length + 1);
  const line = `   ${" ".repeat(width)} | ${" ".repeat(at - 1)}^`;

  return color ? `\u001b[31m${line}\u001b[0m` : line;
}
