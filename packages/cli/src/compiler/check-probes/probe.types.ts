/**
 * The plan of one type check: the generated files that make the project's compiler evaluate
 * RelKit's type rules, and what each compiler error in them means. It is plain data, so the
 * process that builds it can exit before the compiler starts.
 */
import type { Diagnostic } from "relkit/diagnostics";

/** Where one probe's compiler error is reported. */
export interface ProbePosition {
  /** Absolute generated file, with forward slashes. */
  readonly file: string;
  readonly line: number;
  /** One-based column of the probed argument; absent when the whole line is the probe. */
  readonly column?: number;
}

/** A diagnostic reported when the compiler rejects its probe. */
export interface ProbeFinding {
  /** Index of the probe. */
  readonly probe: number;
  /** Probes that replace this finding when the compiler rejects one of them. */
  readonly unless: readonly number[];
  /** Diagnostic; `{}` in its message is the detail the probe printed. */
  readonly diagnostic: Diagnostic;
  /** Replaces `{}` when the probe printed no detail. */
  readonly fallback: string;
}

/** A missing path input diagnostic, which names every parameter whose probe failed. */
export interface PathInputFinding {
  readonly parameters: readonly { readonly name: string; readonly probe: number }[];
  readonly diagnostic: Diagnostic;
}

/** A handler result diagnostic: reported when one part is rejected and no part is untyped. */
export interface HandlerFinding {
  readonly parts: readonly number[];
  readonly diagnostic: Diagnostic;
}

/** Everything the compiler run needs. */
export interface CheckProbePlan {
  /** Absolute directory of the generated files, removed after the run; absent without probes. */
  readonly directory?: string;
  /** Configuration that lists the project's files and the probes. */
  readonly configPath: string;
  /** Configuration without the probes, for errors about the configuration itself. */
  readonly projectConfigPath: string;
  readonly probes: readonly ProbePosition[];
  readonly findings: readonly ProbeFinding[];
  readonly pathInputs: readonly PathInputFinding[];
  readonly handlers: readonly HandlerFinding[];
  /** Diagnostics that need no types. */
  readonly diagnostics: readonly Diagnostic[];
}
