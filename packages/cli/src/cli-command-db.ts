/** Parses database tooling without loading configuration or optional drivers. */
import { Effect } from "effect";
import { Command } from "effect/cli";
import {
  booleanArgs,
  booleanFlag,
  document,
  optionalString,
  optionArgs,
  type SelectInvocation,
} from "./cli-command-shared.js";

/**
 * Builds one subcommand of `relkit db migrate`.
 * @param select - Invocation recorder.
 * @param name - The subcommand.
 * @returns Its syntax; the parsed flags are forwarded as arguments.
 */
function subcommand(select: SelectInvocation, name: "create" | "up" | "down" | "status") {
  const path = ["db", "migrate", name] as const;
  const database = optionalString(path, "database");
  const forward = (args: readonly string[]) =>
    Effect.sync(() => select("db", ["migrate", name, ...args]));
  switch (name) {
    case "create":
      return document(
        Command.make(
          name,
          {
            name: optionalString(path, "name"),
            initial: booleanFlag(path, "initial"),
            adoptTables: booleanFlag(path, "adopt-tables"),
            database,
          },
          (value) =>
            forward([
              ...optionArgs("name", value.name),
              ...booleanArgs("initial", value.initial),
              ...booleanArgs("adopt-tables", value.adoptTables),
              ...optionArgs("database", value.database),
            ]),
        ),
        path,
      );
    case "status":
      return document(
        Command.make(name, { check: booleanFlag(path, "check"), database }, (value) =>
          forward([
            ...booleanArgs("check", value.check),
            ...optionArgs("database", value.database),
          ]),
        ),
        path,
      );
    default:
      return document(
        Command.make(name, { to: optionalString(path, "to"), database }, (value) =>
          forward([...optionArgs("to", value.to), ...optionArgs("database", value.database)]),
        ),
        path,
      );
  }
}

/** Builds the finite migration command under the existing invocation owner. */
export function dbCommand(select: SelectInvocation) {
  const path = ["db", "migrate"] as const;
  const migrate = document(
    Command.make("migrate", {}, () => Effect.sync(() => select("db", ["migrate"]))).pipe(
      Command.withSubcommands([
        subcommand(select, "create"),
        subcommand(select, "up"),
        subcommand(select, "down"),
        subcommand(select, "status"),
      ]),
    ),
    path,
  );
  return document(Command.make("db").pipe(Command.withSubcommands([migrate])), ["db"]);
}
