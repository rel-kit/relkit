/**
 * Reads the variable that tells a CLI process which stage of a staged `relkit check` it runs.
 * Its value is `<stage>:<directory>`; the directory may itself contain colons.
 */
import { CHECK_STAGE_VARIABLE } from "./check-stages.types.js";

/** One process's place in a staged check. */
export interface CheckStageVariable {
  /** `prepare`, `finish`, or `stopped-<signal>`. */
  readonly name: string;
  /** Directory the stages exchange their files in. */
  readonly directory: string;
}

/**
 * Parses the staged-check variable.
 * @param environment - Process environment.
 * @returns The stage and its directory, or undefined outside a staged check.
 */
export function checkStageVariable(
  environment: Readonly<Record<string, string | undefined>> = process.env,
): CheckStageVariable | undefined {
  const value = environment[CHECK_STAGE_VARIABLE];
  if (value === undefined) return undefined;

  const separator = value.indexOf(":");
  return separator < 0
    ? { name: value, directory: "" }
    : { name: value.slice(0, separator), directory: value.slice(separator + 1) };
}
