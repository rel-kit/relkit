/** Stable validation codes for provider authoring failures. */
export type ProviderValidationCode =
  "INVALID_ID" | "INVALID_DESCRIPTOR" | "INVALID_CONNECTION" | "INVALID_PROFILE";
/** Stable codes for connection resolution failures. */
export type ProviderBindingResolutionCode = "MISSING_CONNECTION_VALUE";
