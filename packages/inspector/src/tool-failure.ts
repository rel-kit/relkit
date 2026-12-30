/** Describes why the Inspector stopped, in the parts every RelKit command prints. */
import { Cause } from "effect";
import { InspectionConnectionError } from "relkit/inspector-api/connection";
import {
  createFailure,
  systemFailure,
  type Failure,
  type FailureInput,
} from "relkit/diagnostics/failure";

const USAGE = "RELKIT_INSPECTOR_USAGE";
const UI_FAILED = "RELKIT_INSPECTOR_UI_FAILED";
const NODE_REQUIRED = "RELKIT_INSPECTOR_NODE_REQUIRED";

/** The failure of a run, and the exit status it ends with. */
export interface InspectorFailure {
  readonly failure: Failure;
  readonly exitCode: number;
}

/** What each operation means, when its message is written here or by the launcher and names no secret. */
const KNOWN: Readonly<Record<string, (message: string) => FailureInput>> = {
  "launch.invalid": (message) => ({ code: USAGE, message }),
  "ui.port-in-use": (message) => ({
    code: "RELKIT_PORT_IN_USE",
    message,
    fix: {
      text: "Often another Inspector still runs. Stop it, or choose another port with `--port`.",
    },
  }),
  "ui.port": (message) => ({
    code: "RELKIT_PORT_UNAVAILABLE",
    message,
    fix: { text: "Choose another port with `--port`, or another address with `--hostname`." },
  }),
  "ui.node-missing": (message) => ({ code: NODE_REQUIRED, message }),
  "ui.node-unsupported": (message) => ({ code: NODE_REQUIRED, message }),
  "ui.assets": () => ({
    code: "RELKIT_INSPECTOR_INVALID",
    message: "The interface is missing from the installed @relkit/inspector package.",
  }),
  "ui.spawn": (message) => ({ code: UI_FAILED, message }),
  "ui.exited": (message) => ({
    code: UI_FAILED,
    message,
    fix: { text: "Read what the interface printed before this, fix it, then start it again." },
  }),
  "ui.not-ready": () => ({
    code: UI_FAILED,
    message: "The interface started and did not answer within a minute.",
  }),
  "container.invalid-mounts": (message) => ({ code: "RELKIT_INSPECTOR_CONTAINER", message }),
  "container.invalid-directory": (message) => ({ code: "RELKIT_INSPECTOR_CONTAINER", message }),
};

/**
 * Finds the failure to print for a run that ended.
 * @typeParam Thrown - The errors of the run, narrowed here.
 * @param cause - How the run ended.
 * @returns The record and the exit status. The words of an error nothing here knows stay out, since
 *   they may carry a credential of the session; the operation that failed and the system's own error
 *   are named instead.
 */
export function inspectorFailure<Thrown>(cause: Cause.Cause<Thrown>): InspectorFailure {
  const [error] = cause.reasons.flatMap((reason) =>
    reason._tag === "Fail" && reason.error instanceof InspectionConnectionError
      ? [reason.error]
      : [],
  );
  const known = error === undefined ? undefined : KNOWN[error.operation]?.(error.cause.message);
  if (known !== undefined) {
    return { failure: createFailure(known), exitCode: known.code === USAGE ? 2 : 1 };
  }

  const system = systemFailure(error?.cause);

  return {
    failure: createFailure({
      code: "RELKIT_INSPECTOR_FAILED",
      message:
        error === undefined
          ? "The Inspector stopped because of an unexpected error."
          : `The Inspector stopped during ${error.operation}.`,
      ...(system === undefined ? {} : { causes: [system] }),
    }),
    exitCode: 1,
  };
}
