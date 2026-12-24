/** The types of the publishes and triggers an invocation holds until its commit. */

/** One held publish or trigger. */
export interface HeldSend {
  /** What it is. */
  readonly kind: "publish" | "trigger";
  /** Leaves no record: a hint inside the process, which the caller got no id for. */
  readonly quiet?: true;
  /** The event instance id or the run id the handler received. */
  readonly id: string;
  /** The event or job it goes to. */
  readonly target: string;
  /** Sends it, after the commit. */
  readonly send: () => Promise<void>;
  /**
   * Takes a send held right after this one, so that both leave as one with one record. Only the
   * events of a channel RelKit ships have it (Labs); every other send leaves on its own.
   * @param next - The later send.
   * @returns Whether it was taken.
   */
  readonly join?: (next: HeldSend) => boolean;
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

/** What happened to one held send: the publish record carries it. */
export interface HeldSendOutcome {
  readonly kind: HeldSend["kind"];
  readonly id: string;
  readonly target: string;
  /** Sent after the commit, dropped on a rollback, or failed after the commit. */
  readonly outcome: "sent" | "dropped" | "failed";
}
