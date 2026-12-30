import type { JobUnknownOutcome } from "../contracts/jobs.js";

/** Submission response that requires recovery after an uncertain native write. */
export type UnknownSubmissionOutcome = JobUnknownOutcome & {
  readonly recovery: JobUnknownOutcome["recovery"];
  /** What the native write threw. It stays in this process and is no part of the wire contract. */
  readonly cause?: unknown;
};
