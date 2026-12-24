/** The failure of a call its caller may not make: 401 without a session, 403 with one. */
import {
  ACCESS_DENIED_CODE,
  ACCESS_FAILURE_STATUS,
  UNAUTHENTICATED_CODE,
} from "../contracts/access.js";
import { applicationFailure } from "./failure-factories.js";
import type { InvocationFailure } from "./failure.types.js";

/**
 * Builds the failure of a refused call.
 * @param signedIn - Whether the caller has a session.
 * @returns The `access-denied` failure for a signed-in caller, else the `unauthenticated` one.
 * @example throw accessFailure(false);
 */
export function accessFailure(signedIn: boolean): InvocationFailure {
  const id = signedIn ? ACCESS_DENIED_CODE : UNAUTHENTICATED_CODE;
  return applicationFailure({
    id,
    message: signedIn
      ? "The caller is not allowed to call this function."
      : "This function requires a signed-in session.",
    data: null,
    status: ACCESS_FAILURE_STATUS[id]!,
  });
}
