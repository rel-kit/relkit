/** Passes on what a file prints while it loads, so its last words outlive the process. */
import { writeSync } from "node:fs";

const STDERR = 2;

/** Taken before a file is imported, so the hooks around that import do not see the echo. */
const write = writeSync;

/**
 * Writes captured output to the standard error of the evaluator's process at once: a process that
 * exits or is killed never sends what it captured. Standard output carries the reply.
 * @param text - Output captured from the application.
 */
export function echoOutput(text: string): void {
  try {
    write(STDERR, text);
  } catch {
    // A closed or full pipe loses the echo; the captured text still reaches the reply.
  }
}
