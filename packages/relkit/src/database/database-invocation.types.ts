/** The sessions of one invocation and the options of running one. */
import type { HeldSend, HeldSendOutcome, HeldSendReport } from "./held-sends.types.js";
import type { InvocationSession } from "./invocation-session.types.js";

/** The database sessions of one invocation, by service id. */
export interface DatabaseInvocation {
  /** The session of one service, opened on first use. */
  readonly session: (id: string) => InvocationSession;
  /** The database context of one service, bound to its session. */
  readonly database: (id: string) => object;
  /** The services that wrote. */
  readonly written: () => readonly string[];
  /** Commits every opened transaction, in the order they opened. */
  readonly commit: () => Promise<void>;
  /** Rolls every opened transaction back. */
  readonly rollback: () => Promise<void>;
  /** Holds a publish or trigger until the commit; a nested call hands its own to its caller's. */
  readonly hold: (send: HeldSend) => void;
  /** Records the outcome of a held send, for the publish record. */
  readonly settle: (outcome: HeldSendOutcome) => void;
  /** Sends what was held, after the commit. */
  readonly flush: (report?: (report: HeldSendReport) => void) => Promise<void>;
  /** Drops what was held, after a rollback. */
  readonly drop: () => void;
}

/** A diagnostic of the invocation runner. */
export interface DatabaseInvocationReport {
  /** The `RELKIT_DB_*` code. */
  readonly code:
    "RELKIT_DB_CROSS_DATABASE" | "RELKIT_DB_LONG_TRANSACTION" | "RELKIT_DB_HELD_SEND_FAILED";
  /** What happened, naming the services. */
  readonly message: string;
}

/** How to run one invocation. */
export interface DatabaseInvocationOptions {
  /** The invocation's abort signal: a timeout, a client abort or shutdown. */
  readonly signal?: AbortSignal;
  /** The caller's sessions, for a nested function call. */
  readonly parent?: DatabaseInvocation;
  /** Receives the runner's diagnostics. */
  readonly report?: (report: DatabaseInvocationReport) => void;
  /** The function, for diagnostics. */
  readonly functionId?: string;
  /** Receives the outcome of each held publish and trigger: sent, dropped or failed. */
  readonly settled?: (outcome: HeldSendOutcome) => void;
  /** The function's database access and the caller's causal token (Labs). */
  readonly routing?: import("./replica-session.js").InvocationRouting;
  /** Past this many milliseconds an open transaction is reported once; 5000 by default. */
  readonly longTransactionMs?: number;
}

/** What a function's graph node says about its transaction. */
export interface TransactionModeSource {
  readonly transaction?: "per-call" | "invocation";
  readonly generated?: { readonly generatedBy?: string };
}
