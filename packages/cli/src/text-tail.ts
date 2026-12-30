/** Keeps the end of what a child process prints, so a long run holds no more than that. */

/** Enough for a stack and the lines before it. */
const KEPT = 16_384;

/** The end of a text that arrives in pieces. */
export interface TextTail {
  /** @param text - The next piece. */
  readonly add: (text: string) => void;
  /** Forgets the text, which is no longer needed. */
  readonly clear: () => void;
  /** @returns The end of the text. */
  readonly read: () => string;
}

/**
 * Keeps the end of a text.
 * @returns The tail.
 */
export function textTail(): TextTail {
  let text = "";

  return {
    add: (piece) => {
      text = `${text}${piece}`.slice(-KEPT);
    },
    clear: () => {
      text = "";
    },
    read: () => text,
  };
}
