/** The error of a schedule that a jobs service did not take over from the build. */
import { CodedError } from "../diagnostics/failure/index.js";

const CODE = "RELKIT_JOB_SCHEDULE_SYNC_FAILED";

/**
 * A schedule of this build is not the one the jobs service holds.
 * @example new ScheduleSyncError("The jobs service does not support the kind of schedule hourly is.");
 */
export class ScheduleSyncError extends CodedError<typeof CODE> {
  /** @param message - Why, as one sentence. */
  constructor(message: string) {
    super({ code: CODE, message });
    this.name = "ScheduleSyncError";
  }
}
