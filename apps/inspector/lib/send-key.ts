/** The idempotency key of a test send, which the email and the notification pages share. */
import { actionCause } from "./action-answer";
import { InspectorApiError } from "./api-types";

/** Hands out the key of the next send. */
export interface SendKey {
  /**
   * The key of a send: that of the last one while it is the same send and may have arrived.
   * @param send - What is sent, with its receiver.
   */
  readonly of: (send: unknown) => string;
  /** Ends the last send, with its failure when it has one. */
  readonly settle: (failure?: unknown) => void;
}

/**
 * Keeps the key of a send that may have arrived, so that the same send again is not a second one.
 * A success ends it, since a press after that is meant as another send. A refusal ends it too,
 * since the bridge answers it again under its key, unless an earlier try of the send is in doubt.
 */
export function createSendKey(): SendKey {
  let kept: { readonly send: string; readonly key: string; isInDoubt: boolean } | undefined;
  return {
    of: (send) => {
      const text = JSON.stringify(send);
      if (kept?.send !== text) kept = { send: text, key: crypto.randomUUID(), isInDoubt: false };
      return kept.key;
    },
    settle: (failure) => {
      if (kept !== undefined && mayHaveArrived(failure)) kept.isInDoubt = true;
      if (failure === undefined || kept?.isInDoubt === false) kept = undefined;
    },
  };
}

/**
 * Whether the application may have done what a failed request asked: no answer came, or one that
 * the application did not write.
 * @param error - Thrown request failure.
 */
export function mayHaveArrived(error: unknown): boolean {
  if (!(error instanceof InspectorApiError)) return false;
  if (error.kind !== "http") return true;
  return (error.status ?? 0) >= 500 && typeof error.body?.error !== "string";
}

/**
 * Whether the application answered that the action ran out of time, so what it asked for may be done.
 * @param error - Thrown request failure.
 */
export function ranOutOfTime(error: unknown): boolean {
  return actionCause(error)?.code === "timeout";
}
