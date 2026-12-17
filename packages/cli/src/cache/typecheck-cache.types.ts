/** Contracts of the type-check verdict the cache keeps (design D10). */
import type { Diagnostic } from "relkit/diagnostics";

/** What the type-check digest is computed from, besides the files under the project root. */
export interface TypecheckDigestRequest {
  /** Absolute project root. */
  readonly projectRoot: string;
  /** Check mode; each mode keeps its own verdict. */
  readonly mode: string;
  /** Build identity digest of the check's key. */
  readonly identity: string;
  /** Input digest of the check's key without the identity record, which no compiler reads. */
  readonly sources: string;
  /** Absolute generated directory, hashed as it is on disk. */
  readonly generatedDirectory: string;
  /** Absolute build output, left out of the digest; absent outside `relkit build`. */
  readonly buildDirectory?: string;
}

/** The key of a check, as the type-check digest uses it. */
export interface TypecheckKey {
  /** Build identity digest. */
  readonly identity: string;
  /** Input digest without the identity record, which the check rewrites and no compiler reads. */
  readonly sources: string;
}

/** A type-check that passed, as stored for its digest. */
export interface TypecheckVerdict {
  /** The digest the type-check ran under. */
  readonly digest: string;
  /** The type-check's own diagnostics (warnings and information lines), replayed on a skip. */
  readonly diagnostics: readonly Diagnostic[];
}

/** Where a type-check verdict was reached: its digest and what the digest was computed from. */
export interface TypecheckDigestRecord extends TypecheckKey {
  /** The type-check digest. */
  readonly digest: string;
  /** Absolute generated directory the digest hashed. */
  readonly generatedDirectory: string;
  /** Absolute build output the digest left out, when there was one. */
  readonly buildDirectory?: string;
}
