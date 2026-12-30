/**
 * Retains native resolution failures separately from aggregate selected-package
 * diagnostics. An unreadable manifest is never mislabeled as a missing SDK;
 * initialization failures remain with the executable module owner.
 */
import { Data } from "effect";
import { causeOf, codedFailure, type Failure } from "../diagnostics/failure/index.js";
import type { DependencyDiagnostic } from "./dependency-preflight.types.js";

/** Read-only resolution failed for an installed package or invalid native input. */
export class DependencyResolutionFailure extends Data.TaggedError("DependencyResolutionFailure")<{
  /** Requested package identity used to locate its manifest. */
  readonly package: string;
  /** Consumer/adapter directory used for this resolution attempt. */
  readonly from: string;
  /** Native or schema failure; its Error.cause preserves the original rejection. */
  readonly cause: Error;
}> {}

/** Several safely discovered missing/incompatible requirements, with no installation side effect. */
export class SelectedDependencyFailure extends Data.TaggedError("SelectedDependencyFailure")<{
  /** Stable missing/version diagnostics in deterministic package order. */
  readonly diagnostics: readonly DependencyDiagnostic[];
}> {
  override get message(): string {
    return this.diagnostics.map((entry) => requirement(entry)).join("; ");
  }
  /** The code of the first requirement that is not met. */
  readonly code: DependencyDiagnostic["code"] =
    this.diagnostics[0]?.code ?? "RELKIT_DEPENDENCY_MISSING";
  /** The record the printer reads, with one install command for each package. */
  get failure(): Failure {
    const failures = this.diagnostics.map((entry) =>
      codedFailure({
        code: entry.code,
        message: requirement(entry),
        found: entry.installedVersion ?? "absent",
        expected: entry.supportedRange,
        fix: { text: "Install the package.", command: entry.install },
      }),
    );

    return failures.length === 1 && failures[0] !== undefined
      ? failures[0]
      : codedFailure({ code: this.code, message: this.message, causes: failures });
  }
}

/** A selected module failed after its presence and supported version were checked. */
export class SelectedDependencyInitializationFailure extends Data.TaggedError(
  "SelectedDependencyInitializationFailure",
)<{
  readonly package: string;
  readonly cause: Error;
}> {
  readonly code = "RELKIT_DEPENDENCY_INITIALIZATION_FAILED";
  override get message(): string {
    return `${this.package} failed to load: ${this.cause.message}`;
  }
  /** The record the printer reads. */
  get failure(): Failure {
    const causes = [causeOf(this.cause, this.code)];

    return codedFailure({ code: this.code, message: `${this.package} failed to load.`, causes });
  }
}

function requirement(entry: DependencyDiagnostic): string {
  const capabilities = entry.capabilities.join(", ");

  return `${entry.package}@${entry.supportedRange} (${capabilities}) is required, and the installed version is ${entry.installedVersion ?? "absent"}.`;
}
