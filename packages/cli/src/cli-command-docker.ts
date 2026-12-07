/**
 * Parses `relkit docker` flags into normalized invocation arguments. The dispatcher
 * hands them to commands/docker.ts; parsing reads no project file.
 */
import { Effect } from "effect";
import { Command } from "effect/cli";
import {
  booleanArgs,
  booleanFlag,
  document,
  optionalChoice,
  optionalString,
  optionArgs,
  type SelectInvocation,
} from "./cli-command-shared.js";

/**
 * Builds the Docker files command from its static help metadata.
 * @param select - Records the parsed invocation for the dispatcher.
 * @returns Pure parser syntax emitting `--project-root`, `--runtime` and `--force`.
 */
export function dockerCommand(select: SelectInvocation) {
  const path = ["docker"] as const;
  return document(
    Command.make(
      "docker",
      {
        projectRoot: optionalString(path, "project-root"),
        runtime: optionalChoice(path, "runtime"),
        force: booleanFlag(path, "force"),
      },
      (value) =>
        Effect.sync(() =>
          select("docker", [
            ...optionArgs("project-root", value.projectRoot),
            ...optionArgs("runtime", value.runtime),
            ...booleanArgs("force", value.force),
          ]),
        ),
    ),
    path,
  );
}
