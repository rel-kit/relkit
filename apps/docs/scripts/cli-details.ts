/** Facts per top-level command that the help model lacks; see the shared module for what they are. */
import type { CliDetails } from "./cli-details-shared.js";
import { cliDetailsProject } from "./cli-details-project.js";
import { cliDetailsRuntime } from "./cli-details-runtime.js";

export { failureShape, sharedErrors, sharedExits } from "./cli-details-shared.js";
export type { CliDetails } from "./cli-details-shared.js";

/** Details per top-level command name. */
export const cliDetails: Readonly<Record<string, CliDetails>> = {
  ...cliDetailsProject,
  ...cliDetailsRuntime,
};
