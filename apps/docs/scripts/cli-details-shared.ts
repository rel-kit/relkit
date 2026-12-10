/**
 * Facts about each command that the help model does not carry: how it exits, what `--json` prints
 * and which error codes it reports. Every entry is copied from `packages/cli/src`; the source file
 * that defines each fact is named above it. `cli-pages.ts` fails when a listed code has no error page.
 */

/** One row of a command's exit-code table. */
export type ExitRow = readonly [code: string, meaning: string];

/** What the help model lacks for one top-level command. */
export interface CliDetails {
  /** Rows beyond the exit codes every command shares. */
  readonly exits: readonly ExitRow[];
  /** Markdown for the `--json` section: prose and fenced shapes. */
  readonly json: string;
  /** Error codes the command reports, each with a page under `/docs/errors`. */
  readonly errors: readonly string[];
}

/** Exit codes shared by every command: `CLI_EXIT_CODES` in `main-support.ts`. */
export const sharedExits: readonly ExitRow[] = [
  ["0", "The command succeeded."],
  ["1", "The command failed."],
  [
    "2",
    "Usage error: an unknown command, an unknown option, a missing value or an invalid combination.",
  ],
  ["129", "The command stopped on SIGHUP."],
  ["130", "The command stopped on SIGINT (Ctrl+C), or a migration was interrupted."],
  ["143", "The command stopped on SIGTERM."],
];

/** The failure object `--json` prints on stdout: `createReporter` in `main-support.ts`. */
export const failureShape = `\`\`\`ts
{ ok: false; error: { code: string; message: string } }
\`\`\``;

/** Codes any command can report, from `main-effect.ts` and `main-support.ts`. */
export const sharedErrors = ["RELKIT_CLI_USAGE", "RELKIT_INTERRUPTED", "RELKIT_INTERNAL_ERROR"];

export const diagnostic =
  "`diagnostics` lists the findings; each has `code`, `severity` and `message`, and may have `file`, `line`, `column`, `descriptorId`, `related`, `suggestion` and `documentationPath` (`Diagnostic` in `relkit/diagnostics`).";

export const longRunning = (what: string): string =>
  `${what} It prints no result object. With \`--json\`, log records print on stderr as JSON lines, one per line.`;

export const migrateStatus =
  '`status` is one of `"preview"`, `"noop"`, `"committed"`, `"rolled-back"` or `"refused"`.';
