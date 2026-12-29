/**
 * Keeps the failures that a rejected Promise cannot carry. A `Cause` may hold several, for example
 * a command and the scope it closed, and only one of them can be thrown.
 */
import { Cause } from "effect";
import { cliOriginalError } from "./cli-errors.js";

const others = new WeakMap<object, readonly unknown[]>();

/**
 * Chooses the error to throw for a cause and keeps the other failures beside it.
 * @typeParam E - Typed failures of the operation.
 * @param cause - The settled cause.
 * @returns The original error, whose identity callers rely on.
 */
export function thrownOf<E>(cause: Cause.Cause<E>): unknown {
  const thrown = Cause.squash(cause);
  const owner = cliOriginalError(thrown);
  const rest = cause.reasons.flatMap((reason) => {
    if (Cause.isInterruptReason(reason)) {
      return [];
    }

    const error = cliOriginalError(Cause.isFailReason(reason) ? reason.error : reason.defect);

    return error === owner ? [] : [error];
  });
  if (typeof owner === "object" && owner !== null && rest.length > 0) {
    others.set(owner, rest);
  }

  return thrown;
}

/**
 * Reads the failures that ended a command together with the thrown one.
 * @param thrown - The caught value.
 * @returns The other errors, in the order they happened.
 */
export function failuresBeside(thrown: unknown): readonly unknown[] {
  const owner = cliOriginalError(thrown);

  return typeof owner === "object" && owner !== null ? (others.get(owner) ?? []) : [];
}
