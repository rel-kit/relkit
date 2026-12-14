/** Parses `relkit rename <kind> <from> <to>` without loading the application. */
import { Effect } from "effect";
import { Command } from "effect/cli";
import {
  booleanArgs,
  booleanFlag,
  document,
  optionArgs,
  optionalString,
  stringArgument,
  type SelectInvocation,
} from "./cli-command-shared.js";

/**
 * Builds the rename command from its shared metadata.
 * @param select - Invocation recorder.
 * @returns The rename command.
 */
export function renameCommand(select: SelectInvocation) {
  const path = ["rename"] as const;
  return document(
    Command.make(
      "rename",
      {
        kind: stringArgument(path, "kind"),
        from: stringArgument(path, "from"),
        to: stringArgument(path, "to"),
        projectRoot: optionalString(path, "project-root"),
        write: booleanFlag(path, "write"),
        acceptIdentityChange: booleanFlag(path, "accept-identity-change"),
      },
      (value) =>
        Effect.sync(() =>
          select("rename", [
            value.kind,
            value.from,
            value.to,
            ...optionArgs("project-root", value.projectRoot),
            ...booleanArgs("write", value.write),
            ...booleanArgs("accept-identity-change", value.acceptIdentityChange),
          ]),
        ),
    ),
    path,
  );
}
