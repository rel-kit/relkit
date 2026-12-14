/**
 * The deprecated entry point `relkit/agents/state.types`. It re-exports, from `relkit/agents/adapter`, the
 * same values and types it published before, so code written against it keeps working; import
 * them from `relkit/agents/adapter` instead. An application's import of this path is reported as
 * `RELKIT_DEPRECATED_AGENT_SUBPATHS`, and `relkit migrate` rewrites it (rule `agents-adapter-import`).
 */
export type {
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentObservation,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentProgressScope,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentRequestScope,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentWaitingRequest,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentWaitingState,
  /** @deprecated Import from `relkit/agents/adapter`. */
  BrowserMessage,
  /** @deprecated Import from `relkit/agents/adapter`. */
  BrowserMessagePart,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ControlClaim,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ControlEffectOutcome,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ControlRecord,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ControlStatus,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ExecutionClaim,
  /** @deprecated Import from `relkit/agents/adapter`. */
  JournalCheckpoint,
  /** @deprecated Import from `relkit/agents/adapter`. */
  JournalRecord,
  /** @deprecated Import from `relkit/agents/adapter`. */
  RunOwner,
  /** @deprecated Import from `relkit/agents/adapter`. */
  RunStatus,
  /** @deprecated Import from `relkit/agents/adapter`. */
  StoredApproval,
  /** @deprecated Import from `relkit/agents/adapter`. */
  StoredRun,
  /** @deprecated Import from `relkit/agents/adapter`. */
  StoredRunRouting,
  /** @deprecated Import from `relkit/agents/adapter`. */
  StoredThread,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ThreadListItem,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ThreadSnapshot,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ThreadStatus,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ToolPartState,
} from "../adapter.js";
