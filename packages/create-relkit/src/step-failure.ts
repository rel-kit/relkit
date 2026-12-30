/** Builds the failure of one step of a creation from what the program that ran it printed. */

import { basename } from "node:path";
import { createFailure } from "relkit/diagnostics/failure";
import { GenerateProjectError } from "./generate-types.js";
import type { GeneratorCommandResult } from "./generator-process.types.js";
import { nestedResult, printedText } from "./nested-result.js";
import { ownedFindings } from "./written-files.js";

/** What failed, in the words of the user. */
const STEPS: Readonly<Record<string, string>> = {
  install: "The new project's packages could not be installed",
  git: "The Git repository could not be created",
  doctor: "This machine is not ready for the new project",
  prepare: "The new project did not pass its check",
};

/** One finished program that did not succeed. */
export interface FailedStep {
  readonly command: readonly string[];
  readonly step: string;
  readonly result: GeneratorCommandResult;
}

/**
 * Describes a failed step. The two that run `relkit` report what it found; a package manager and
 * Git are passed through.
 * @param failed - The program and its result.
 * @returns The failure, with one cause per error found and the rest of the output.
 */
export function stepFailure({ command, step, result }: FailedStep): GenerateProjectError {
  const [executable = step, first] = command;
  const source = [basename(executable), ...(first === undefined ? [] : [first])].join(" ");
  const code = `RELKIT_CREATE_${step.toUpperCase()}_FAILED`;
  const nested = step === "doctor" || step === "prepare";
  const { findings, text } = nested
    ? nestedResult(result)
    : { findings: [], text: printedText(result) };
  // Every file of the project comes from RelKit's template, except what was installed.
  const { causes } = ownedFindings(
    findings,
    { wrote: (file) => !file.includes("node_modules/") },
    code,
  );
  const message = `${STEPS[step] ?? `${step} failed`}: \`${source}\` stopped with exit code ${result.exitCode}.`;

  return new GenerateProjectError(
    code,
    message,
    undefined,
    undefined,
    createFailure({
      code,
      message,
      ...(causes.length === 0 ? {} : { causes }),
      ...(text === "" ? {} : { output: { source, text } }),
    }),
  );
}
