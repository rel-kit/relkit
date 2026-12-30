/**
 * A progress line that leaves the keyboard alone. The spinner of `@clack/prompts` reads keys, and
 * on Ctrl+C it ends the process with status 0 before a command can clean up.
 */

import { styleText } from "node:util";
import type { ProgressLine } from "./progress-line.types.js";

export type * from "./progress-line.types.js";

const FRAMES = ["◒", "◐", "◓", "◑"] as const;
const FRAME_MS = 80;
const CLEAR_LINE = "\r\u001b[2K";

/**
 * Creates a progress line. Nothing is written before it starts.
 * @param output - The terminal, standard error by default, so a redirected result stays clean.
 * @returns The line, owned by the caller, which ends it with `stop`, `error` or `clear`.
 * @example const line = createProgressLine(); line.start("Installing"); line.stop("Installed.");
 */
export function createProgressLine(
  output: { readonly write: (text: string) => void; readonly columns?: number } = process.stderr,
): ProgressLine {
  let text = "";
  let frame = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const draw = () => {
    // A line longer than the terminal would wrap, and only its last row could be cleared.
    const width = Math.max(1, (output.columns || 80) - 4);
    output.write(`${CLEAR_LINE}${styleText("magenta", FRAMES[frame]!)}  ${text.slice(0, width)}`);
    frame = (frame + 1) % FRAMES.length;
  };
  const end = (last: string) => {
    if (timer === undefined) {
      return;
    }

    clearInterval(timer);
    timer = undefined;
    output.write(`${CLEAR_LINE}${last}`);
  };

  return {
    start: (message) => {
      if (timer !== undefined) {
        return;
      }

      text = message;
      draw();
      timer = setInterval(draw, FRAME_MS);
      timer.unref();
    },
    message: (message) => {
      text = message;
    },
    stop: (message) => end(`${styleText("green", "◇")}  ${message}\n`),
    error: (message) => end(`${styleText("red", "■")}  ${message}\n`),
    clear: () => end(""),
  };
}
