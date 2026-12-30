import { createFailure, type Failure } from "relkit/diagnostics/failure";

/** Codes of a wrong command line, which exit with the usage status. */
export const GRAPH_USAGE_CODES: readonly string[] = [
  "RELKIT_GRAPH_USAGE",
  "RELKIT_GRAPH_HASH_INVALID",
];

/** Existing graph command exception, preserved at Promise and reporter boundaries. */
export class GraphCommandError extends Error {
  readonly code: string;
  /** What the printer shows. */
  readonly failure: Failure;
  /**
   * Constructs the public failure without changing its code or message.
   * @param code - Established graph diagnostic code.
   * @param message - Existing human-readable failure text.
   * @param causes - What went wrong first, when something did.
   */
  constructor(code: string, message: string, causes: readonly Failure[] = []) {
    super(message);
    this.name = "GraphCommandError";
    this.code = code;
    this.failure = createFailure({ code, message, ...(causes.length === 0 ? {} : { causes }) });
  }
}
