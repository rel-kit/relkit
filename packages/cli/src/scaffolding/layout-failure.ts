/** Builds the failure of `relkit add` in a project whose service folders break the layout rules. */

import type { ApplicationLayout } from "relkit/contracts";
import { createFailure } from "relkit/diagnostics/failure";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";

/**
 * Lists every layout problem with its file.
 * @param issues - What the layout discovery found; at least one.
 * @returns The failure, with one cause per problem.
 */
export function layoutFailure(issues: ApplicationLayout["issues"]): AddScaffoldError {
  const code = ADD_FAILURE_CODES.invalidProject;
  const message = "The service folders of this project break the layout rules.";
  const causes = issues.map((issue) =>
    createFailure({
      code: issue.code,
      message: issue.message,
      where: { file: issue.file, owner: "project" },
      related: issue.related.map((file) => ({ file })),
    }),
  );

  return new AddScaffoldError(code, message, createFailure({ code, message, causes }));
}
