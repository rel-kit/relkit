/** The defect of a function that failed with an error its declaration does not cover. */
import { CodedError } from "../diagnostics/failure/index.js";

/**
 * An error a function raised without declaring it, or with data its declaration refuses.
 * @example new UndeclaredError("orders.gone", "an error it does not declare");
 */
export class UndeclaredError extends CodedError<"RELKIT_ERROR_UNDECLARED"> {
  /** The function that raised it. */
  readonly functionId: string | undefined;

  /**
   * @param id - The error the function raised.
   * @param why - What is wrong with it, as the end of the sentence.
   * @param functionId - The function that raised it.
   */
  constructor(id: string, why: string, functionId?: string) {
    super({
      code: "RELKIT_ERROR_UNDECLARED",
      message: `The function failed with "${id}", ${why}.`,
    });
    this.name = "UndeclaredError";
    this.functionId = functionId;
  }
}
