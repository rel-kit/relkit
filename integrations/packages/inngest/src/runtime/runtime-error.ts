/** The error of a run or a task that Inngest and RelKit do not agree on. */
import { CodedError } from "relkit/diagnostics/failure";

/**
 * An Inngest run, task or schedule cannot be used as RelKit needs it.
 * @example throw new InngestRuntimeError(code, "The event holds no RelKit data.");
 */
export class InngestRuntimeError extends CodedError {
  /**
   * @param code - The `RELKIT_*` code of the catalog, whose page holds the fix.
   * @param message - What was found, as one sentence.
   */
  constructor(code: string, message: string) {
    super({ code, message });
    this.name = "InngestRuntimeError";
  }
}
