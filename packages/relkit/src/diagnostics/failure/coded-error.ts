/** The base of every coded error a RelKit library throws. */

import type { Failure, FailureCarrier, FailureInput } from "./failure.types.js";
import { codedFailure } from "./failure.js";

/**
 * An error whose message is one sentence and whose fix, docs page and causes are data on `failure`.
 * @example class ProjectError extends CodedError<"RELKIT_PROJECT_REQUIRED"> {}
 */
export abstract class CodedError<Code extends string = string> extends Error {
  /** The stable `RELKIT_*` code. */
  readonly code: Code;
  /** The record the printer reads. */
  readonly failure: Failure;

  /**
   * @param input - The failure; its message becomes the error's message.
   * @param options - The native cause, kept for a debugger; `input.causes` is what prints.
   */
  protected constructor(input: FailureInput & { readonly code: Code }, options?: ErrorOptions) {
    super(input.message, options);
    this.code = input.code;
    this.failure = codedFailure(input);
  }
}

/**
 * Creates a `TypeError` with a record, for an API whose documented error is a `TypeError`.
 * @typeParam Code - The error's code.
 * @param input - The failure; its message becomes the error's message.
 * @returns The error with `code` and `failure`.
 * @example throw codedTypeError({ code: "RELKIT_AUTH_CONFIG", message, fix: { text } });
 */
export function codedTypeError<Code extends string>(
  input: FailureInput & { readonly code: Code },
): TypeError & FailureCarrier & { readonly code: Code } {
  return Object.assign(new TypeError(input.message), {
    code: input.code,
    failure: codedFailure(input),
  });
}
