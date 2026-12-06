import type { JsonValue, TracePropagation } from "../contracts/index.js";
import type {
  JobWireEnvelope,
  JobUnknownOutcome,
  RunCancellationReceipt,
  RunHandle,
  RunRetryReceipt,
} from "../contracts/jobs.js";

/** Scope, signal, and tracing data passed to one provider operation. */
export interface OperationContext {
  readonly signal: AbortSignal;
  readonly application: string;
  readonly environment: string;
  readonly scope: string;
  readonly service: string;
  readonly serviceGeneration: string;
  readonly operationId?: string;
  readonly deadlineMs?: number;
  readonly correlationId?: string;
  readonly parentRunId?: string;
  readonly propagation?: TracePropagation;
  readonly acceptanceIdentity?: string;
  readonly occurrenceIdentity?: string;
  readonly inputSchemaHash?: string;
  readonly retryOfRunId?: string;
}

/** Provider request created from a validated job submission. */
export interface NativeSubmission {
  readonly jobId: string;
  readonly taskId: string;
  readonly taskVersion: string;
  readonly buildId: string;
  readonly execution?: "durable" | "retryable";
  readonly scope?: string;
  readonly input: JsonValue;
  readonly operationId: string;
  /**
   * The run id RelKit made for a trigger held until a database commit, a UUIDv7 that is also the
   * idempotency key; an adapter that can name its run with it does.
   */
  readonly runId?: string;
  readonly idempotencyKey?: string;
  readonly canonicalInput?: JobWireEnvelope;
  readonly inputHash?: string;
  readonly inputSchemaHash?: string;
  readonly policy?: JsonValue;
  readonly scheduledFor?: string;
  readonly tags?: readonly string[];
  readonly correlationId?: string;
  readonly parentRunId?: string;
  readonly propagation?: TracePropagation;
  readonly acceptanceIdentity?: string;
  readonly occurrenceIdentity?: string;
  readonly retryOfRunId?: string;
}

/** Provider acknowledgement for an accepted submission. */
export type NativeReceipt = RunHandle | JobUnknownOutcome;
/** Provider acknowledgement for a run control operation. */
export type NativeControlReceipt = RunCancellationReceipt | RunRetryReceipt | JobUnknownOutcome;

/** Provider-facing watch request contract at the adapter boundary. */
export interface NativeWatchRequest {
  readonly runId: string;
  readonly after?: string;
}

/** Provider-facing cancel request contract at the adapter boundary. */
export interface NativeCancelRequest {
  readonly runId: string;
  readonly operationId: string;
  readonly reason?: string;
}

/** Provider-facing retry request contract at the adapter boundary. */
export interface NativeRetryRequest {
  readonly runId: string;
  readonly operationId: string;
  readonly retryIdentity?: string;
  readonly canonicalInput?: JobWireEnvelope;
  readonly inputHash?: string;
  readonly inputSchemaHash?: string;
  readonly taskId?: string;
  readonly jobId?: string;
  readonly taskVersion?: string;
  readonly buildId?: string;
  readonly scope?: string;
  readonly acceptanceIdentity?: string;
  readonly canonicalAdmission?: {
    readonly validatePinnedInput: true;
    readonly allocateFreshBudget: true;
    readonly clearInitialDelay: true;
  };
}
