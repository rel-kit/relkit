/** What the printer needs from its caller. It reads no globals and chooses no stream. */

/** What a code catalog says about a code. */
export interface CatalogAdvice {
  readonly fix: string;
  /** The commands the fix works under; without it, all of them. */
  readonly commands?: readonly string[];
  readonly docs: string;
}

/** Looks a code up in a catalog. */
export type Catalog = (code: string) => CatalogAdvice | undefined;

/** How a failure prints. */
export interface PrintOptions {
  /** The `relkit` command that failed, which decides whether a catalog fix applies. */
  readonly command?: string;
  /** Where codes are looked up; without it, only the advice on the failure itself prints. */
  readonly catalog?: Catalog;
  /** Whether to color the severity and the marked position. */
  readonly color?: boolean;
}

/** How a failure prints in a terminal. */
export interface TerminalOptions extends PrintOptions {
  /** The terminal width; 80 when it is not known. */
  readonly columns?: number;
  /** Whether to print long output whole. */
  readonly verbose?: boolean;
}

/** How a failure prints when output is redirected. */
export interface PlainOptions extends PrintOptions {
  /** Whether the first line names the severity also without a location, as a diagnostic does. */
  readonly severity?: boolean;
}

/** The next step and the page to print for one failure. */
export interface Advice {
  /** The failed rule's own advice, printed in place of the fix. */
  readonly suggestion?: string;
  readonly fix?: string;
  /** A command to run, printed on its own line. */
  readonly command?: string;
  /** What to know besides the command, printed after it. */
  readonly note?: string;
  readonly docs?: string;
}

/** The `error` member of a `--json` failure. */
export interface FailureJson {
  readonly code: string;
  readonly message: string;
  readonly fix?: string;
  readonly suggestion?: string;
  readonly docs?: string;
  readonly where?: { readonly file: string; readonly line?: number; readonly column?: number };
  readonly found?: string;
  readonly expected?: string;
  readonly owner?: "project" | "command";
  readonly causes?: readonly FailureJson[];
  readonly output?: { readonly source: string; readonly text: string };
}

/** How one invocation prints its failures. */
export interface OutputForm {
  readonly json: boolean;
  /** Whether a person reads the text in a terminal; otherwise a file, a pipe or CI does. */
  readonly terminal: boolean;
  readonly verbose: boolean;
  readonly color: boolean;
  readonly columns: number;
}

/** What decides an output form besides the arguments. */
export interface OutputTarget {
  readonly stream: { readonly isTTY?: boolean; readonly columns?: number };
  readonly environment: Readonly<Record<string, string | undefined>>;
}

/** The lines of a failure and the stream they are written to. */
export interface PrintedFailure {
  readonly stream: "stdout" | "stderr";
  readonly lines: readonly string[];
}
