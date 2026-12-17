/**
 * Parses `relkit service diff` and `relkit service info` into normalized invocation arguments
 * (design D28 and D29, Labs). The dispatcher hands them to commands/service.ts; parsing reads nothing.
 */
import { Effect } from "effect";
import { Command } from "effect/cli";
import {
  document,
  optionArgs,
  optionalString,
  stringArgument,
  type SelectInvocation,
} from "./cli-command-shared.js";

/**
 * Builds the service command group from its static help metadata.
 * @param select - Records the parsed invocation for the existing dispatcher.
 * @returns Pure parser syntax for `diff` and `info`.
 * @experimental Exported services are Labs and can change in any release.
 */
export function serviceCommand(select: SelectInvocation) {
  const diffPath = ["service", "diff"] as const;
  const diff = document(
    Command.make(
      "diff",
      {
        name: stringArgument(diffPath, "name"),
        to: optionalString(diffPath, "to"),
        projectRoot: optionalString(diffPath, "project-root"),
      },
      (value) =>
        Effect.sync(() =>
          select("service", [
            "diff",
            value.name,
            ...optionArgs("to", value.to),
            ...optionArgs("project-root", value.projectRoot),
          ]),
        ),
    ),
    diffPath,
  );
  const infoPath = ["service", "info"] as const;
  const info = document(
    Command.make(
      "info",
      {
        target: stringArgument(infoPath, "package"),
        projectRoot: optionalString(infoPath, "project-root"),
      },
      (value) =>
        Effect.sync(() =>
          select("service", [
            "info",
            value.target,
            ...optionArgs("project-root", value.projectRoot),
          ]),
        ),
    ),
    infoPath,
  );
  return document(Command.make("service").pipe(Command.withSubcommands([diff, info])), ["service"]);
}
