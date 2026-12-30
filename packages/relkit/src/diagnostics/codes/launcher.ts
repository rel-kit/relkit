/** Codes reported by the `relkit` command before it hands over to the project's CLI. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const launcherCodes = [
  {
    code: "RELKIT_BUN_REQUIRED",
    title: "Bun is needed to run this command",
    happened: "The command runs on Bun, and Bun is not installed or could not be started.",
    fix: "Install Bun 1.4.1 or later from https://bun.sh and open a new terminal, then run the command again.",
  },
  {
    code: "RELKIT_PACKAGE_RUNNER_FAILED",
    title: "The package runner could not be started",
    happened:
      "`relkit create` fetches `create-relkit` with the package manager that ran it, and that program is not installed or could not be started.",
    fix: "Install the program the message names and open a new terminal, then run the command again.",
  },
  {
    code: "RELKIT_PROJECT_MANIFEST_INVALID",
    title: "A package.json is not valid JSON",
    happened:
      "The `relkit` command read a `package.json`, of the project or of a package it needs, and could not use it.",
    fix: "Correct the JSON of the file in the message, then run the command again.",
  },
  {
    code: "RELKIT_PROJECT_CLI_INVALID",
    title: "The installed CLI package is damaged",
    happened:
      "The `relkit` command found `@relkit/cli` in the project, but its `package.json` names no `relkit` command or points outside the package.",
    fix: "Reinstall `@relkit/cli` as a development dependency of the project, then run the command again.",
  },
  {
    code: "RELKIT_PROJECT_CLI_REQUIRED",
    title: "The project does not install the RelKit CLI",
    happened:
      "The `relkit` command runs the `@relkit/cli` package installed in your project, and the project does not declare or install it.",
    fix: "Add `@relkit/cli` to the project's development dependencies, then run the command again.",
  },
  {
    code: "RELKIT_PROJECT_CLI_VERSION",
    title: "The project's CLI version differs from relkit",
    happened:
      "The `relkit` command and the project's `@relkit/cli` have different versions. Every RelKit package is released with the same version.",
    fix: "Install the same version of `relkit` and `@relkit/cli` in the project, then run the command again.",
  },
  {
    code: "RELKIT_PROJECT_REQUIRED",
    title: "The command was run outside a project",
    happened:
      "The `relkit` command looked for a `package.json` in the current folder and its parents and found none.",
    fix: "Run the command from your project folder, pass `--project-root <folder>`, or create a project with `relkit create <name>`.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
