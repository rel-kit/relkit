import { createFailure, issuesFailure, type Failure } from "../diagnostics/failure/index.js";
import type {
  ProviderRegistryErrorCode,
  ProviderRegistryIssue,
} from "./provider-registry.types.js";
export type {
  AcquiredProvider,
  ProviderCapability,
  ProviderHandle,
  ProviderReadinessDuration,
  ProviderRegistry,
  ProviderRegistryErrorCode,
  ProviderRegistryIssue,
  ProviderRegistryOptions,
  ProviderReplacements,
  ProviderRequirement,
} from "./provider-registry.types.js";

/** Compatibility error containing redacted provider startup, lookup or release issues. */
export class ProviderRegistryError extends Error {
  readonly code: ProviderRegistryErrorCode;
  readonly issues: readonly ProviderRegistryIssue[];
  /** The record the printer reads. */
  readonly failure: Failure;

  /** Retain the stable public diagnostic fields for this compatibility error.
   * @param issues - Mutable safe diagnostics collected during verification.
   * @param cause - Why a provider refused, without the words of its own error.
   * @returns undefined
   */
  constructor(issues: readonly ProviderRegistryIssue[], cause?: Failure) {
    const stable = Object.freeze(issues.map((issue) => Object.freeze({ ...issue })));
    super(stable.map((issue) => issue.message).join("; "));
    this.name = "ProviderRegistryError";
    this.code = stable[0]?.code ?? "RELKIT_PROVIDER_METADATA_INVALID";
    this.issues = stable;
    const failure = issuesFailure(this.code, stable);
    this.failure = cause === undefined ? failure : createFailure({ ...failure, causes: [cause] });
  }
}
