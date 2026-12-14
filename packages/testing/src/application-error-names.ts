/** Matches a raised application error to a route's declared error response, by stored ID or name. */
import { nameOfStoredId } from "relkit/contracts";

/** A route's declared response, as the test HTTP layer reads it. */
interface DeclaredResponse {
  readonly kind?: string;
  readonly id?: string;
  readonly errorId?: string;
}

/**
 * Whether a declared error response covers a raised error. A function that lists its errors by
 * name gives the name, `orders.notFound`; the raised error carries its stored ID, which for a kept
 * ID such as `orders.not-found` differs only in each segment's case.
 * @param response - A route's declared response.
 * @param storedId - The raised error's stored ID.
 * @returns True when the response declares that error.
 */
export function declaresError(response: DeclaredResponse, storedId: string): boolean {
  if (response.kind !== "error") return false;
  return (
    response.errorId === storedId ||
    response.id === storedId ||
    response.errorId === nameOfStoredId(storedId)
  );
}

/**
 * A function's declared errors: its error descriptors, then the names it lists, such as
 * `errors: ["orders.notFound"]`, which the descriptor keeps under `declaredErrors`.
 * @param target - A route's function descriptor.
 * @returns Each error descriptor, then each name.
 */
export function declaredErrorsOf(target: {
  readonly errors?: readonly unknown[];
  readonly declaredErrors?: readonly unknown[];
}): readonly unknown[] {
  const names = (target.declaredErrors ?? []).filter((entry) => typeof entry === "string");
  return [...(target.errors ?? []), ...names];
}
