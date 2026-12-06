/** Parses `relkit auth generate` and `relkit remove auth <plugin>` without loading the application. */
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
 * Builds `relkit auth`.
 * @param select - Invocation recorder.
 * @returns Its syntax.
 */
export function authCommand(select: SelectInvocation) {
  const path = ["auth", "generate"] as const;
  const generate = document(
    Command.make("generate", { database: optionalString(path, "database") }, (value) =>
      Effect.sync(() => select("auth", ["generate", ...optionArgs("database", value.database)])),
    ),
    path,
  );
  return document(Command.make("auth").pipe(Command.withSubcommands([generate])), ["auth"]);
}

/**
 * Builds `relkit remove`.
 * @param select - Invocation recorder.
 * @returns Its syntax.
 */
export function removeCommand(select: SelectInvocation) {
  const path = ["remove", "auth"] as const;
  const auth = document(
    Command.make(
      "auth",
      { plugin: stringArgument(path, "plugin"), database: optionalString(path, "database") },
      (value) =>
        Effect.sync(() =>
          select("remove", ["auth", value.plugin, ...optionArgs("database", value.database)]),
        ),
    ),
    path,
  );
  return document(Command.make("remove").pipe(Command.withSubcommands([auth])), ["remove"]);
}
