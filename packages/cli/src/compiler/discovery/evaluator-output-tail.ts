/** Keeps the end of what a long-lived child prints, for the day it dies without an answer. */

/** Enough for a stack and the lines before it. */
const KEPT = 16_384;

/** How long the last output may take to arrive after the child is gone. */
const GRACE_MS = 200;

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

/** The kept end of one child's output. */
export interface OutputTail {
  /** Waits for output still in the pipes, shortly: a grandchild may hold them open. */
  readonly drained: () => Promise<void>;
  /** Forgets what earlier work printed. */
  readonly clear: () => void;
  /** @returns The last characters printed. */
  readonly text: () => string;
}

/**
 * Reads a child's output streams for as long as it runs, so a full pipe never blocks it.
 * @param streams - Standard output and standard error.
 * @returns The end of both, in the order it arrived.
 */
export function outputTail(streams: readonly ReadableStream<Uint8Array>[]): OutputTail {
  const tail = textTail();
  const reads = streams.map(async (stream) => {
    const decoder = new TextDecoder();
    for await (const chunk of stream) {
      tail.add(decoder.decode(chunk, { stream: true }));
    }
  });
  // A pipe that breaks with its child has given all it had.
  const ended = Promise.allSettled(reads);

  return {
    drained: () =>
      new Promise((resolve) => {
        const timer = setTimeout(resolve, GRACE_MS);
        void ended.then(() => {
          clearTimeout(timer);
          resolve();
        });
      }),
    clear: tail.clear,
    text: tail.read,
  };
}
