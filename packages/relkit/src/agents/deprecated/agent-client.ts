/**
 * The deprecated entry point `relkit/agents/agent-client`. It re-exports, from `relkit/agents/adapter`, the
 * same values and types it published before, so code written against it keeps working; import
 * them from `relkit/agents/adapter` instead. An application's import of this path is reported as
 * `RELKIT_DEPRECATED_AGENT_SUBPATHS`, and `relkit migrate` rewrites it (rule `agents-adapter-import`).
 */
export {
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentClientPolicyError,
  /** @deprecated Import from `relkit/agents/adapter`. */
  clientPolicyCount,
  /** @deprecated Import from `relkit/agents/adapter`. */
  clientPolicyFailures,
  /** @deprecated Import from `relkit/agents/adapter`. */
  copyAgentChat,
  /** @deprecated Import from `relkit/agents/adapter`. */
  copyAgentChatEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  copyAgentClientPolicy,
  /** @deprecated Import from `relkit/agents/adapter`. */
  copyAgentClientPolicyEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  copyAgentControls,
  /** @deprecated Import from `relkit/agents/adapter`. */
  copyAgentControlsEffect,
} from "../adapter.js";
export type {
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentChatMapping,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentClientEvents,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentClientPolicy,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentControl,
} from "../adapter.js";
