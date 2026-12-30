/** The failure of the launcher, before any project code runs. */

import { CodedError, type FailureInput } from "../diagnostics/failure/index.js";

/** Why no command was started. */
export class LauncherError extends CodedError {
  /**
   * @param input - The failure; its message becomes the error's message.
   * @param options - The native cause, kept for a debugger.
   */
  constructor(input: FailureInput, options?: ErrorOptions) {
    super(input, options);
    this.name = "LauncherError";
  }
}
