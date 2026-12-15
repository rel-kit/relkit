/**
 * The command an invocation selects, read before the CLI parser loads. It follows the parser:
 * only the root's shared flags may come before a command that runs, so an option value there is
 * never taken for the command.
 */
import { COMMAND_PREFIX_FLAGS } from "./cli-root-flags.js";

/**
 * Reads the command word.
 * @param args - Literal CLI arguments.
 * @returns The command, or undefined when the parser would run none.
 */
export function commandWord(args: readonly string[]): string | undefined {
  const at = args.findIndex((arg) => !COMMAND_PREFIX_FLAGS.includes(arg));
  const word = at === -1 ? undefined : args[at];
  return word === undefined || word.startsWith("-") ? undefined : word;
}

/**
 * Tells whether an invocation starts the `relkit dev` server.
 * @param args - Literal CLI arguments.
 * @returns Whether the command is `dev` without `--prepare`.
 */
export function startsDevServer(args: readonly string[]): boolean {
  return commandWord(args) === "dev" && !args.includes("--prepare");
}
