/**
 * The deprecated entry point `relkit/agents/observability`. It re-exports, from `relkit/agents/adapter`, the
 * same values and types it published before, so code written against it keeps working; import
 * them from `relkit/agents/adapter` instead. An application's import of this path is reported as
 * `RELKIT_DEPRECATED_AGENT_SUBPATHS`, and `relkit migrate` rewrites it (rule `agents-adapter-import`).
 */
export {
  /** @deprecated Import from `relkit/agents/adapter`. */
  AGENT_OBSERVABILITY_PROTOCOL,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AGENT_OBSERVABILITY_VERSION,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentCapturePolicyError,
  /** @deprecated Import from `relkit/agents/adapter`. */
  captureAgentContent,
  /** @deprecated Import from `relkit/agents/adapter`. */
  captureAgentContentEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  createAgentCapturePolicy,
  /** @deprecated Import from `relkit/agents/adapter`. */
  createAgentCapturePolicyEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  createAgentSpanCapture,
  /** @deprecated Import from `relkit/agents/adapter`. */
  createAgentSpanCaptureEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  emitAgentEdge,
  /** @deprecated Import from `relkit/agents/adapter`. */
  emitAgentEdgeEffect,
} from "../adapter.js";
export type {
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentCapturePolicy,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentCaptureRecord,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentEdgeRelationship,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentObservabilitySink,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentObservedEdge,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentRuntimeHooks,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentSpanCapture,
} from "../adapter.js";
