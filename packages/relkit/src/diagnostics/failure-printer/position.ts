/** Writes a location as `file:line:column`, as far as it is known. */

import type { FailureLocation } from "../failure/index.js";

/**
 * Formats a location.
 * @param where - The location.
 * @returns The path with its line and column when they are known.
 */
export function position({ file, line, column }: FailureLocation): string {
  return [file, line, column].filter((part) => part !== undefined).join(":");
}
