/**
 * The one record of a failure or warning RelKit prints. It is plain JSON, so it crosses worker and
 * process boundaries unchanged. This entry loads neither Effect nor the code catalog: the launcher
 * and a built server import it.
 */

/** How serious a failure is, with the severities of a diagnostic. */
export type FailureSeverity = "info" | "warning" | "error";

/** Whose file a location names: the project's own, or one the running command wrote. */
export type FailureOwner = "project" | "command";

/** A place in a source file. A file that failed as a whole has no line. */
export interface FailureLocation {
  /** The path, relative to the project where possible. */
  readonly file: string;
  /** The line, from 1. */
  readonly line?: number;
  /** The column, from 1. */
  readonly column?: number;
  /** Whose file it is, when the command that failed knows. */
  readonly owner?: FailureOwner;
}

/** A second place that belongs to the failure, such as the other holder of a duplicate ID. */
export interface FailureRelated extends FailureLocation {
  /** What this place has to do with the failure. */
  readonly message?: string;
  /** The source text of `file`, for the lines printed around the position. */
  readonly frame?: string;
}

/** The next step. */
export interface FailureFix {
  /** What to do, in one or two imperative sentences. */
  readonly text: string;
  /** A command to run, printed on its own line. */
  readonly command?: string;
  /** What to know besides the command, such as the other choices, printed after it. */
  readonly note?: string;
  /** The `relkit` commands this fix works under; without it, the fix works under every command. */
  readonly commands?: readonly string[];
}

/** Text a tool or the application printed. RelKit passes it through and does not rewrite it. */
export interface FailureOutput {
  /** Who printed it, such as `bun install` or `your application`. */
  readonly source: string;
  /** The text, with secrets masked. */
  readonly text: string;
}

/** One failure or warning, as data. */
export interface Failure {
  /** The stable `RELKIT_*` code. */
  readonly code: string;
  /** What happened, in one sentence, without the code, the fix or the docs link. */
  readonly message: string;
  readonly severity: FailureSeverity;
  /** What the command could not do, such as `Could not add the service "billing".` */
  readonly headline?: string;
  readonly where?: FailureLocation;
  /** The source text of `where.file`, for the lines printed around the position. */
  readonly frame?: string;
  /** The value that was found, when the failed rule compares two values. */
  readonly found?: string;
  /** The value that was expected, when the failed rule compares two values. */
  readonly expected?: string;
  readonly fix?: FailureFix;
  /** The failed rule's own advice, which replaces the fix. */
  readonly suggestion?: string;
  /** The docs page, when it is not the page of the code. */
  readonly docs?: string;
  readonly related?: readonly FailureRelated[];
  /** The failures this one wraps, with secrets masked. */
  readonly causes?: readonly Failure[];
  readonly output?: FailureOutput;
  /** What the command did and did not do, printed last. */
  readonly outcome?: string;
}

/** The fields a caller names; the severity defaults to `error`. */
export type FailureInput = Omit<Failure, "severity"> & Partial<Pick<Failure, "severity">>;

/** An error that carries its record. */
export interface FailureCarrier {
  readonly failure: Failure;
}
