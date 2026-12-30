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
/** Public scaffold failure retaining its stable code, name and category-specific exit status. */
export class AddScaffoldError extends Error {
  readonly exitCode: 1 | 2 | 130;
  /**
   * Creates a canonical add failure with its category-specific exit code.
   * @param code - Stable add failure category.
   * @param message - User-facing failure diagnostic.
   * @param failure - The record the printer shows, when it knows more than the code and message.
   * @returns The canonical public error instance.
   */
  constructor(
    readonly code: AddFailureCode,
    message: string,
    readonly failure?: Failure,
  ) {
    super(message);
    this.name = "AddScaffoldError";
    this.exitCode =
      code === ADD_FAILURE_CODES.usage ? 2 : code === ADD_FAILURE_CODES.cancellation ? 130 : 1;
  }
}
