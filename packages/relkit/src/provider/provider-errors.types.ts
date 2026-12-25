/** Stable validation codes for provider authoring failures. */
export type ProviderValidationCode =
  "INVALID_ID" | "INVALID_DESCRIPTOR" | "INVALID_CONNECTION" | "INVALID_PROFILE";
/** Stable codes for connection failures: a required value that no option or variable gives, or one
 * that the adapter's runtime cannot use. */
export type ProviderBindingResolutionCode = "MISSING_CONNECTION_VALUE" | "INVALID_CONNECTION_VALUE";
