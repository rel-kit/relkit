/** Tells a migration record that is not there from one that may not be used. */
import type { CliAdapterError } from "../cli-errors.js";
import { isMissingFile } from "../cli-errors.js";
import { fail } from "../cli-failure.js";

/**
 * Names a missing record; every other failure keeps its own error.
 * @param code - The command's code for a record it cannot use.
 * @param path - The record.
 * @returns The mapping of a failed read.
 */
export function missingReceipt(code: string, path: string) {
  return (error: CliAdapterError) =>
    isMissingFile(error) ? fail(code, `There is no migration record at ${path}.`) : error;
}
