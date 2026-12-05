/** The session of one invocation on one database service, as the invocation runner holds it. */
import type { SessionPort } from "./session.types.js";

/** One invocation's session on one database service. */
export interface InvocationSession {
  /** The port its repositories run on. */
  readonly port: SessionPort;
  /** Whether a write ran in it. */
  readonly wrote: () => boolean;
  /** Commits the transaction, or releases a nested call's savepoint; nothing when none opened. */
  readonly commit: () => Promise<void>;
  /** Rolls the transaction back, or back to a nested call's savepoint. */
  readonly rollback: () => Promise<void>;
  /** Opens the session of a nested function call that joins this one. */
  readonly child: () => InvocationSession;
}
