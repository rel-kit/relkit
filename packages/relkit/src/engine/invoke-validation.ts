/** Checks the values of one invocation; a refusal names the function whose schema refused. */
import { enginePromise } from "./engine-runtime.js";
import type { InvocationContext, InvocationTarget } from "./invoke-types.js";
import { validated, validateDeclaredError } from "./invoke-utils.js";

/** The declaration of the function, without the types of its values. */
type Checked = Pick<
  InvocationTarget<unknown, unknown, InvocationContext>,
  "id" | "input" | "output" | "errors"
>;

/**
 * Checks what a function was called with.
 * @param target - The function.
 * @param value - The input.
 * @returns An effect yielding the parsed input.
 */
export const checkedInput = ({ id, input }: Checked, value: unknown) =>
  enginePromise(() => validated(input, value, "input", id));

/**
 * Checks what a function returned.
 * @param target - The function.
 * @param value - The return value.
 * @returns An effect yielding the parsed output.
 */
export const checkedOutput = ({ id, output }: Checked, value: unknown) =>
  enginePromise(() => validated(output, value, "output", id));

/**
 * Checks the error a function failed with against the ones it declares.
 * @param target - The function.
 * @param error - The normalized failure.
 * @returns An effect yielding the same error, or a defect for one it does not declare.
 */
export const checkedError = (
  { id, errors }: Checked,
  error: Parameters<typeof validateDeclaredError>[1],
) => enginePromise(() => validateDeclaredError(errors, error, id));
