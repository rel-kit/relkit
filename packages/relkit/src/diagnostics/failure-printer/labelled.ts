/** Lays text out in a label column, wrapped at the terminal width without breaking a word. */

/** The label column: two spaces, the longest label, and the gap before the text. */
const LABEL_WIDTH = 11;

/** A narrower terminal gets lines of this width, since every word would stand alone. */
const NARROWEST = 20;

/** The indentation of lines that continue a field. */
export const FIELD_PAD = " ".repeat(LABEL_WIDTH);

/**
 * Prints a label with its text; lines after the first align under the text.
 * @param label - The label, or an empty text to continue the field above.
 * @param text - The text.
 * @param columns - The terminal width.
 * @returns The lines.
 */
export function labelled(label: string, text: string, columns: number): readonly string[] {
  return wrapped(text, columns, {
    first: label === "" ? FIELD_PAD : `  ${label}`.padEnd(LABEL_WIDTH),
    rest: FIELD_PAD,
  });
}

/**
 * Wraps the first line of a text at spaces. A word longer than the width, such as a path or URL,
 * stays whole on a line of its own. The lines after it keep their layout: a compiler's indentation
 * carries meaning.
 * @param text - The text.
 * @param columns - The terminal width, prefix included.
 * @param prefix - What starts the first line and the lines after it, both of one width.
 * @returns The lines.
 */
export function wrapped(
  text: string,
  columns: number,
  prefix: { readonly first: string; readonly rest: string },
): readonly string[] {
  const width = Math.max(columns - prefix.first.length, NARROWEST);
  const [first = "", ...rest] = text.split("\n");
  const lines = first.split(" ").reduce<readonly string[]>((lines, word) => {
    const last = lines.at(-1);

    return last === undefined || (last !== "" && last.length + 1 + word.length > width)
      ? [...lines, word]
      : [...lines.slice(0, -1), `${last} ${word}`];
  }, []);

  return [...lines, ...rest].map(
    (line, index) => `${index === 0 ? prefix.first : prefix.rest}${line}`,
  );
}
