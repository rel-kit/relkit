/** Turns what the parser refused into a failure that shows the command to run. */
import type { CliError } from "effect/cli";
import { createFailure, type Failure, type FailureFix } from "relkit/diagnostics/failure";
import { findCliHelp } from "./cli-help-model.js";

const USAGE = "RELKIT_CLI_USAGE";

type ParserError = Extract<CliError.CliError, { readonly _tag: "ShowHelp" }>["errors"][number];
type UnknownSubcommand = Extract<ParserError, { readonly _tag: "UnknownSubcommand" }>;

/** Removed commands, with the step that replaces each; they stay unknown to the parser. */
const REMOVED_COMMANDS: Readonly<Record<string, FailureFix>> = {
  deploy: { text: "Build a Docker image and deploy that:", command: "relkit docker" },
  local: {
    text: "Write the Docker files, then run `docker compose up -d`:",
    command: "relkit docker",
  },
};

/**
 * Reads the failure of an invocation the parser refused.
 * @param error - The parser's error.
 * @returns A record whose fix is a command: the closest match, the option filled in, or the help.
 * @example usageFailure(error).fix?.command; // "relkit add constants"
 */
export function usageFailure(error: CliError.CliError): Failure {
  if (error._tag !== "ShowHelp") {
    return partFailure(error, ["relkit"]);
  }

  const unknown = error.errors.find((entry) => entry._tag === "UnknownSubcommand");
  if (unknown !== undefined) {
    return unknownCommand(unknown, error.commandPath);
  }

  const [first, ...rest] = error.errors.map((entry) => partFailure(entry, error.commandPath));
  if (first === undefined) {
    return createFailure({ code: USAGE, message: error.message, fix: helpFix(error.commandPath) });
  } else if (rest.length === 0) {
    return first;
  } else {
    return createFailure({
      code: USAGE,
      message: `${rest.length + 1} arguments of \`${error.commandPath.join(" ")}\` are not valid.`,
      causes: [first, ...rest],
    });
  }
}

function unknownCommand(unknown: UnknownSubcommand, commandPath: readonly string[]): Failure {
  const { subcommand, suggestions } = unknown;
  const path = unknown.parent ?? commandPath;
  const parent = path.slice(1);
  const root = parent.length === 0;
  const names = findCliHelp(parent)?.commands.map(({ name }) => name) ?? [];
  const available = `Available ${root ? "commands" : "subcommands"}: ${names.join(", ")}.`;
  const [closest] = suggestions;
  const removed =
    root && Object.hasOwn(REMOVED_COMMANDS, subcommand) ? REMOVED_COMMANDS[subcommand] : undefined;
  const match =
    closest === undefined
      ? { text: available }
      : {
          text: "Did you mean this command?",
          command: [...path, closest].join(" "),
          note: available,
        };

  return createFailure({
    code: "RELKIT_UNKNOWN_COMMAND",
    message: root
      ? `Unknown command "${subcommand}".`
      : `Unknown subcommand "${subcommand}" for "${path.join(" ")}".`,
    fix: removed ?? match,
  });
}

function partFailure(error: CliError.CliError, commandPath: readonly string[]): Failure {
  const command = commandPath.join(" ");

  if (error._tag === "UnrecognizedOption") {
    const [closest] = error.suggestions;
    const message = `Unknown option "${error.option}" for "${command}".`;
    const { text, ...help } = helpFix(commandPath);

    return createFailure({
      code: USAGE,
      message,
      fix: { ...help, text: closest === undefined ? text : `Did you mean \`${closest}\`? ${text}` },
    });
  } else if (error._tag === "MissingOption") {
    return createFailure({
      code: USAGE,
      message: `\`${command}\` needs the option --${error.option}.`,
      fix: {
        text: "Add the option:",
        command: `${command} --${error.option} ${sampleValue(commandPath, error.option)}`,
      },
    });
  } else if (error._tag === "MissingArgument") {
    return createFailure({
      code: USAGE,
      message: `${error.argument} is required`,
      fix: { text: "Add it to the command:", command: `${command} <${error.argument}>` },
    });
  } else if (error._tag === "InvalidValue") {
    return createFailure({
      code: USAGE,
      message: error.message,
      found: error.value,
      expected: error.expected.replace(/^Expected:? /u, ""),
      fix: helpFix(commandPath),
    });
  } else {
    return createFailure({ code: USAGE, message: error.message, fix: helpFix(commandPath) });
  }
}

function helpFix(commandPath: readonly string[]): FailureFix {
  return {
    text: "List the options of the command:",
    command: `${commandPath.join(" ")} --help`,
  };
}

function sampleValue(commandPath: readonly string[], name: string): string {
  const option = findCliHelp(commandPath.slice(1))?.options.find((entry) => entry.name === name);

  return option?.values?.[0] ?? `<${name}>`;
}
