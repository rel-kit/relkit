/** The types of the publishes and triggers an invocation holds until its commit. */

/** One held publish or trigger. */
export interface HeldSend {
  /** What it is. */
  readonly kind: "publish" | "trigger";
  /** The event instance id or the run id the handler received. */
  readonly id: string;
  /** The event or job it goes to. */
  readonly target: string;
  /** Sends it, after the commit. */
  readonly send: () => Promise<void>;
  /** Called when a rollback drops it. */
  readonly dropped?: () => void;
}

/** A held send that failed after the commit. */
export interface HeldSendReport {
  readonly code: "RELKIT_DB_HELD_SEND_FAILED";
  /** What failed, naming the id and the target. */
  readonly message: string;
  /** The event instance id or run id. */
  readonly id: string;
  /** The provider's failure. */
  readonly cause: Error;
}
