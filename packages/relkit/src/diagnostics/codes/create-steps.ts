/** Codes of the programs `relkit create` runs while it builds the project. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const createStepCodes = [
  {
    code: "RELKIT_CREATE_INSTALL_FAILED",
    title: "The new project's packages could not be installed",
    happened:
      "The package manager stopped with an error while it installed the new project's dependencies. No project was created.",
    fix: "Read the package manager's output, fix the cause (often network or registry access), then run the create command again. `--no-install` skips this step.",
  },
  {
    code: "RELKIT_CREATE_GIT_FAILED",
    title: "The Git repository could not be created",
    happened: "`git init` stopped with an error in the new project. No project was created.",
    fix: "Read Git's output and fix the cause, or pass `--no-git`, then run the create command again.",
  },
  {
    code: "RELKIT_CREATE_DOCTOR_FAILED",
    title: "This machine is not ready for the new project",
    happened:
      "`relkit doctor` ran in the new project and found something missing on this machine. No project was created.",
    fix: "Read the checks that failed, fix them, then run the create command again.",
  },
  {
    code: "RELKIT_CREATE_PREPARE_FAILED",
    title: "The new project did not pass its check",
    happened:
      "RelKit checked the project it had just written, and the check failed. No project was created.",
    fix: "This is a mistake in RelKit or its template. Report this on the RelKit issue tracker with the full output.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
