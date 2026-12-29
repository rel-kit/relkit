import type { CandidateVerificationCode } from "./verification.types.js";

/** Existing native/public verification error; internal workflows retain its identity. */
export class CandidateVerificationError extends Error {
  readonly code: CandidateVerificationCode;
  /**
   * @param code - Existing bounded readiness failure.
   * @param message - Public diagnostic detail.
   * @param options - What the last request failed with.
   */
  constructor(code: CandidateVerificationCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "CandidateVerificationError";
    this.code = code;
  }
}
