/** The failure of a `relkit add` request, with its stable codes. */

import type { Failure } from "relkit/diagnostics/failure";

/** Stable public diagnostic codes for scaffold failure categories. */
export const ADD_FAILURE_CODES = Object.freeze({
  usage: "RELKIT_ADD_USAGE",
  invalidProject: "RELKIT_ADD_INVALID_PROJECT",
  collision: "RELKIT_ADD_COLLISION",
  unsupportedSourceShape: "RELKIT_ADD_UNSUPPORTED_SOURCE_SHAPE",
  installation: "RELKIT_ADD_INSTALLATION_FAILED",
  validation: "RELKIT_ADD_VALIDATION_FAILED",
  cancellation: "RELKIT_ADD_CANCELLED",
  /** A flat-layout service at `src/templates` holds the folder emails and PDFs need. */
  templatesFolderTaken: "RELKIT_TEMPLATES_FOLDER_TAKEN",
  /** The pdfcn registry could not be read at the revision the CLI records. */
  pdfBlockRegistry: "RELKIT_PDF_BLOCK_REGISTRY_UNREACHABLE",
} as const);
/** Stable public diagnostic category of AddScaffoldError. */
export type AddFailureCode = (typeof ADD_FAILURE_CODES)[keyof typeof ADD_FAILURE_CODES];
/** One error of the failed project check, split into the parts a terminal labels. */
export interface AddFailureFinding {
  /** The error's own code, such as `RELKIT_ID_INVALID` or `TS2322`. */
  readonly code: string;
  /** What the check said; lines after the first are its continuation, printed as they are. */
  readonly message: readonly string[];
  /** `file:line:column`, when the error names a file. */
  readonly where?: string;
  /** A remark on the location, such as that the command generated the file and rolled it back. */
  readonly whereNote?: string;
  /** The error's own next step. */
  readonly fix?: string;
  /** The error's own docs page. */
  readonly docs?: string;
}
/** A failed `relkit add`, as the parts a terminal prints under labels. */
export interface AddFailureReport {
  /** What failed and that nothing was changed, with the name the user typed. */
  readonly headline: string;
  readonly findings: readonly AddFailureFinding[];
  /** The one next step for the whole failure, when the findings' own steps do not apply. */
  readonly fix?: string;
  /** The docs page that goes with `fix`. */
  readonly docs?: string;
  /** What to do once the findings are fixed. */
  readonly then?: string;
}
/** Public scaffold failure retaining its stable code, name and category-specific exit status. */
export class AddScaffoldError extends Error {
  readonly exitCode: 1 | 2 | 130;
  /**
   * Creates a canonical add failure with its category-specific exit code.
   * @param code - Stable add failure category.
   * @param message - User-facing failure diagnostic.
   * @param report - The same failure in labelled parts, for a terminal.
   * @param failure - The record the printer shows, when it knows more than the code and message.
   * @returns The canonical public error instance.
   */
  constructor(
    readonly code: AddFailureCode,
    message: string,
    readonly report?: AddFailureReport,
    readonly failure?: Failure,
  ) {
    super(message);
    this.name = "AddScaffoldError";
    this.exitCode =
      code === ADD_FAILURE_CODES.usage ? 2 : code === ADD_FAILURE_CODES.cancellation ? 130 : 1;
  }
}
