/** The last line of a command that failed or was stopped: what was not done, or may be half done. */

const NOT_DONE: Readonly<Record<string, string>> = {
  build: "Nothing was built.",
  check: "The project did not pass the check.",
  create: "The project was not created.",
  dev: "The development server is not running.",
  start: "The server is not running.",
};

const HALF_DONE: Readonly<Record<string, string>> = {
  db: "Some migrations may already be applied. Run `relkit db migrate status` to see which.",
  migrate: "Some files may already be changed. The records in `.relkit/migrations` name them.",
  rename: "Some files may already be changed. The records in `.relkit/migrations` name them.",
};

/** How a command ended. */
export interface CommandEnd {
  readonly command: string | undefined;
  readonly exitCode: number;
  /** Whether it printed a result, such as a list of findings, instead of a failure. */
  readonly reported: boolean;
}

/**
 * Says what a failed command did not do.
 * @param end - The command and how it ended.
 * @returns One sentence.
 */
export function outcomeOf({ command, exitCode, reported }: CommandEnd): string {
  const known = command === undefined ? undefined : NOT_DONE[command];

  if (command === undefined) {
    return "No command was run.";
  } else if (exitCode === 2) {
    return `\`relkit ${command}\` did nothing.`;
  } else if (known !== undefined) {
    return known;
  } else if (reported) {
    return `\`relkit ${command}\` ended with status ${exitCode}.`;
  } else {
    return `\`relkit ${command}\` did not finish.`;
  }
}

/** Subcommands of these commands that only read, or only write a new file. */
const HARMLESS: ReadonlySet<string> = new Set(["status", "create", "--help"]);

/** These commands only show what they would do, unless an argument asks for more. */
const PREVIEWS: ReadonlySet<string> = new Set(["migrate", "rename"]);
const WRITES = /^--(?:write|rollback)(?:=|$)/u;

/**
 * Says what a stopped command may already have done.
 * @param command - The command that was stopped.
 * @param args - Its command line.
 * @returns One sentence, or undefined for a command that leaves nothing half done.
 */
export function halfDone(
  command: string | undefined,
  args: readonly string[] = [],
): string | undefined {
  const harmless =
    args.some((argument) => HARMLESS.has(argument)) ||
    (command !== undefined &&
      PREVIEWS.has(command) &&
      !args.some((argument) => WRITES.test(argument)));

  return command === undefined || harmless ? undefined : HALF_DONE[command];
}
