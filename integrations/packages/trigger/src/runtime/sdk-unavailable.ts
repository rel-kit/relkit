/** The failure of a Trigger.dev SDK that does not load. */
import { causeOf, CodedError } from "relkit/diagnostics/failure";

const CODE = "RELKIT_TRIGGER_SDK_UNAVAILABLE";

/**
 * `@trigger.dev/sdk` is not installed, or it failed while it loaded; the cause says which.
 * @experimental
 * @example throw new TriggerSdkUnavailableError(cause);
 */
export class TriggerSdkUnavailableError extends CodedError<typeof CODE> {
  /** @param cause - Why the SDK did not load. */
  constructor(cause: unknown) {
    super(
      {
        code: CODE,
        message: "The @trigger.dev/sdk package could not be loaded.",
        causes: [causeOf(cause, CODE)],
      },
      { cause },
    );
    this.name = "TriggerSdkUnavailableError";
  }
}
