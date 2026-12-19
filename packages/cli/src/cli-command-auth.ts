/** Parses `relkit auth generate`, `relkit remove auth <plugin>` and `relkit remove service <name>` without loading the application. */
import { Effect } from "effect";
import { Command } from "effect/cli";
import {
  booleanFlag,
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
      { name: stringArgument(path, "name"), database: optionalString(path, "database") },
      (value) =>
        Effect.sync(() =>
          select("remove", ["auth", value.name, ...optionArgs("database", value.database)]),
        ),
    ),
    path,
  );
  const servicePath = ["remove", "service"] as const;
  const service = document(
    Command.make(
      "service",
      {
        name: stringArgument(servicePath, "name"),
        dropTables: booleanFlag(servicePath, "drop-tables"),
        projectRoot: optionalString(servicePath, "project-root"),
      },
      (value) =>
        Effect.sync(() =>
          select("remove", [
            "service",
            value.name,
            ...(value.dropTables ? ["--drop-tables"] : []),
            ...optionArgs("project-root", value.projectRoot),
          ]),
        ),
    ),
    servicePath,
  );
  return document(Command.make("remove").pipe(Command.withSubcommands([auth, service])), [
    "remove",
  ]);
}
