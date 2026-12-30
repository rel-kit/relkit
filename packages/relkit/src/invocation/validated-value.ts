/**
 * Keeps what a schema refused behind a validation error for as long as the error lives.
 * The error itself never holds them, so no log or response can carry a rejected value by accident.
 */
import { sharedAcrossCopies } from "./package-identity.js";
import type { StandardIssue, StandardSchemaV1 } from "../schema/index.js";

/** What a validation error refused, and the schema that refused it. */
export interface ValidatedValue {
  readonly schema: StandardSchemaV1;
  readonly value: unknown;
  readonly issues: readonly StandardIssue[];
  /** The function whose schema it is. */
  readonly functionId?: string | undefined;
}

const values = sharedAcrossCopies(
  "validated-values@1",
  () => new WeakMap<object, ValidatedValue>(),
);

/**
 * Remembers what an error refused.
 * @typeParam Failure - The class of the error.
 * @param error - The validation error.
 * @param refused - The schema, the value it refused and the issues.
 * @returns The same error.
 */
export function keepValidated<Failure extends object>(
  error: Failure,
  refused: ValidatedValue,
): Failure {
  values.set(error, refused);

  return error;
}

/**
 * Finds what an error refused.
 * @param error - The validation error.
 * @returns What it refused, or undefined for an error that was made without it.
 */
export function validatedValue(error: object): ValidatedValue | undefined {
  return values.get(error);
}
