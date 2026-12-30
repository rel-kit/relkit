/** Codes reported by the `relkit` command when a command cannot start from what you typed or built. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const cliInvocationCodes = [
  {
    code: "RELKIT_CLI_START_FAILED",
    title: "The relkit command could not start",
    happened:
      "A module of the RelKit CLI could not be loaded, so no command ran. An interrupted install is the usual reason.",
    fix: "Delete `node_modules`, install the project's packages again, then run the command again.",
  },
  {
    code: "RELKIT_CHECK_STAGE_FAILED",
    title: "A step of relkit check stopped",
    happened:
      "`relkit check` runs its steps in separate processes, and one of them ended without the result the next one needs.",
    fix: "Run `relkit check --no-cache`. If it stops again, report this on the RelKit issue tracker with the full output.",
  },
  {
    code: "RELKIT_TIMINGS_FAILED",
    title: "The timings could not be printed",
    happened:
      "`--timings` measured the command, but its report could not be written. The command itself is not affected.",
    fix: "Run the command again with `--timings`. If it fails again, report this on the RelKit issue tracker with the full output.",
  },
  {
    code: "RELKIT_START_BUILD_MISSING",
    title: "No build to start",
    happened:
      "`relkit start` found no complete build in `.relkit/build`, because the project was never built or the last build did not finish.",
    fix: "Run `relkit build` in the project and wait for it to succeed, then run `relkit start` again.",
  },
  {
    code: "RELKIT_UNKNOWN_COMMAND",
    title: "Unknown relkit command",
    happened: "`relkit` has no command with the name you typed.",
    fix: "Run `relkit --help` to see every command, or `relkit <command> --help` to see its subcommands.",
  },
  {
    code: "RELKIT_EVALUATOR_UNCAUGHT",
    title: "A project file raised an error nothing caught",
    happened:
      "RelKit imported the project's files, and code that kept running after an import threw an error or rejected a promise.",
    fix: "Find the file and line in the message or in the stack, then handle the error there or move the work into a handler.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
