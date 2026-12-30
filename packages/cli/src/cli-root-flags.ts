/** The options the root command accepts before a command, shared by the parser and `bin.ts`. */

/** The root's shared flags, which every command also accepts. */
export const JSON_FLAG = "json";
export const VERBOSE_FLAG = "verbose";

/**
 * Options that may come before the command with the command still running. The parser's
 * built-ins (`--help`, `--version`, `--completions`) there print instead, and any other option
 * there makes it show help.
 */
export const COMMAND_PREFIX_FLAGS: readonly string[] = [`--${JSON_FLAG}`, `--${VERBOSE_FLAG}`];
