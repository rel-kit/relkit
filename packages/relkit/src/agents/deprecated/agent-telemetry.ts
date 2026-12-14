/**
 * The deprecated entry point `relkit/agents/agent-telemetry`. It re-exports, from `relkit/agents/adapter`, the
 * same values and types it published before, so code written against it keeps working; import
 * them from `relkit/agents/adapter` instead. An application's import of this path is reported as
 * `RELKIT_DEPRECATED_AGENT_SUBPATHS`, and `relkit migrate` rewrites it (rule `agents-adapter-import`).
 */
export {
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentTelemetry,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentTelemetryLive,
  /** @deprecated Import from `relkit/agents/adapter`. */
  observeAgent,
} from "../adapter.js";
export type {
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentOperation,
  /** @deprecated Import from `relkit/agents/adapter`. */
  AgentTelemetryService,
} from "../adapter.js";
