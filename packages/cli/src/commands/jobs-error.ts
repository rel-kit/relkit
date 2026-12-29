/** The failure of a `relkit jobs` command. */

import type { Failure } from "relkit/diagnostics/failure";

/** Existing public jobs error constructor and code contract. */
export class JobsCommandError extends Error {
  /**
   * Constructs the unchanged public jobs diagnostic.
   * @param code - Existing usage, protocol or ambiguous-submission code.
   * @param message - Existing actionable diagnostic.
   * @param failure - The record the printer shows, when it knows more than the code and message.
   */
  constructor(
    readonly code:
      | "RELKIT_JOBS_USAGE"
      | "RELKIT_JOBS_INPUT_INVALID"
      | "RELKIT_JOBS_MANIFEST_INVALID"
      | "RELKIT_JOBS_REQUEST_FAILED"
      | "RELKIT_JOB_SUBMISSION_UNKNOWN",
    message: string,
    readonly failure?: Failure,
  ) {
    super(message);
    this.name = "JobsCommandError";
  }
}
