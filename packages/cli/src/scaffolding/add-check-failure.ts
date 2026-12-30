/** Builds the failure of a project check that `relkit add` ran after it wrote its files. */

import { createFailure } from "relkit/diagnostics/failure";
import {
  ADD_FAILURE_CODES,
  AddScaffoldError,
  type AddRequest,
  type ScaffoldPlan,
} from "create-relkit/add-types";
import type { GeneratorCommandResult } from "create-relkit/generator-process.types";
import type { NestedResult } from "create-relkit/nested-result";
import { ownedFindings } from "create-relkit/written-files";
import { normalizeArtifactName } from "./add-name.js";

/** A check that names no error did not finish, so there is nothing in the project to fix yet. */
const CRASHED = {
  text: "Run the check on its own. If it passes without the new files, report this as a bug at https://github.com/rel-kit/relkit/issues/new with the command you ran and this message:",
  command: "relkit check",
};

/**
 * Builds the failure of a check that did not pass after the plan's files were written. When every
 * error is only about files the plan creates, the user has nothing to fix, and the failure says
 * where to report a likely RelKit bug.
 * @param check - What the check found.
 * @param plan - The plan whose files were written and are rolled back.
 * @param exitCode - Exit status of the check, for one that printed no result.
 * @returns The failure, with one cause per error.
 */
export function checkFailure(
  { findings, text }: NestedResult,
  plan: ScaffoldPlan,
  exitCode: GeneratorCommandResult["exitCode"],
): AddScaffoldError {
  const code = ADD_FAILURE_CODES.validation;
  const created = new Set(
    plan.operations.filter(({ action }) => action === "create").map(({ path }) => path),
  );
  const { generated, causes } = ownedFindings(
    findings,
    {
      wrote: (file) => created.has(file),
      fileOf: (id) => plan.artifacts.find((artifact) => artifact.id === id)?.path,
    },
    code,
  );
  const message = `${couldNotAdd(plan.request)}: ${reason(causes.length, generated, exitCode)}`;

  return new AddScaffoldError(
    code,
    message,
    createFailure({
      code,
      message,
      ...(causes.length === 0 ? { fix: CRASHED } : { causes }),
      ...(text === "" ? {} : { output: { source: "relkit check", text } }),
    }),
  );
}

/** Says why in the words that follow the name of what was added. */
function reason(errors: number, generated: boolean, exitCode: number): string {
  if (errors === 0) {
    return `the project check stopped with exit code ${exitCode} and named no error.`;
  } else if (generated) {
    return "the files it generated did not pass the project check.";
  } else {
    return "the project check failed with the new files in place.";
  }
}

/**
 * Says what was not added, by the name as typed. A service whose folder got another name shows both.
 * @param request - What the user asked to add.
 * @returns The start of a sentence, such as `Could not add the service "billing"`.
 */
export function couldNotAdd(request: AddRequest): string {
  if (!("name" in request) || request.name === "") {
    return `Could not add the ${request.kind}`;
  }

  // Only a service is written under its whole name; other kinds drop a suffix such as `Job`.
  const written =
    request.kind === "service" ? normalizeArtifactName(request.name).fileStem : request.name;
  const named = `Could not add the ${request.kind} "${request.name}"`;

  return written === request.name ? named : `${named} (written as \`${written}\`)`;
}
