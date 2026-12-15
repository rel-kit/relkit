/**
 * Parses `relkit cache clear` into normalized invocation arguments. The dispatcher hands them to
 * commands/cache.ts; parsing reads and removes nothing.
 */
import { Effect } from "effect";
import { Command } from "effect/cli";
import {
  document,
  optionArgs,
  optionalString,
  type SelectInvocation,
} from "./cli-command-shared.js";

/**
 * Builds the cache command from its static help metadata.
 * @param select - Records the parsed invocation for the existing dispatcher.
 * @returns Pure parser syntax emitting `clear` and an optional `--project-root` pair.
 */
export function cacheCommand(select: SelectInvocation) {
  const path = ["cache", "clear"] as const;
  const clear = document(
    Command.make("clear", { projectRoot: optionalString(path, "project-root") }, (value) =>
      Effect.sync(() =>
        select("cache", ["clear", ...optionArgs("project-root", value.projectRoot)]),
      ),
    ),
    path,
  );
  return document(Command.make("cache").pipe(Command.withSubcommands([clear])), ["cache"]);
}
