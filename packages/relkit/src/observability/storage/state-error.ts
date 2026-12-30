/** The failure of stored development records that another RelKit version wrote. */
import { CodedError } from "../../diagnostics/failure/index.js";

/**
 * The records under `.relkit/observability` have a format this version does not read.
 * @example throw new ObservabilityStateError();
 */
export class ObservabilityStateError extends CodedError<"RELKIT_OBSERVABILITY_STATE_INCOMPATIBLE"> {
  override readonly name = "ObservabilityStateError";

  constructor() {
    super({
      code: "RELKIT_OBSERVABILITY_STATE_INCOMPATIBLE",
      message: "The stored development records have a format this RelKit version does not read.",
    });
  }
}
