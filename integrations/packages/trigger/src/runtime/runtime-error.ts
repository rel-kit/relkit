/** The error of a run or a task that Trigger.dev and RelKit do not agree on. */
import { CodedError } from "relkit/diagnostics/failure";

/**
 * A Trigger.dev run, task or schedule cannot be used as RelKit needs it.
 * @example throw new TriggerRuntimeError(code, "The event holds no RelKit data.");
 */
export class TriggerRuntimeError extends CodedError {
  /**
   * @param code - The `RELKIT_*` code of the catalog, whose page holds the fix.
   * @param message - What was found, as one sentence.
   */
  constructor(code: string, message: string) {
    super({ code, message });
    this.name = "TriggerRuntimeError";
  }
}
