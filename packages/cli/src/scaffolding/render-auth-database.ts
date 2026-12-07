/**
 * Validates the static mount of the Better Auth handler that `relkit add auth` plans.
 */

import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";

/**
 * Requires a supported non-root static URL for the sole native auth mount.
 * @param value - Requested auth base URL path.
 * @returns Nothing when the mount can be represented by the existing route API.
 * @throws AddScaffoldError when path parameters or a root mount make it unsupported.
 */
export function validateAuthBasePath(value: string): void {
  if (!/^\/(?:[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)*)?$/.test(value) || value === "/") {
    throw new AddScaffoldError(ADD_FAILURE_CODES.usage, `Invalid auth base path: ${value}`);
  }
}
