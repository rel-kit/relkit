/**
 * The deprecated entry point `relkit/agents/agent-validation-schema`. It re-exports, from `relkit/agents/adapter`, the
 * same values and types it published before, so code written against it keeps working; import
 * them from `relkit/agents/adapter` instead. An application's import of this path is reported as
 * `RELKIT_DEPRECATED_AGENT_SUBPATHS`, and `relkit migrate` rewrites it (rule `agents-adapter-import`).
 */
export {
  /** @deprecated Import from `relkit/agents/adapter`. */
  assertAgentSchema,
  /** @deprecated Import from `relkit/agents/adapter`. */
  assertAgentSchemaEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  isAgentSchema,
  /** @deprecated Import from `relkit/agents/adapter`. */
  isAgentSchemaEffect,
} from "../adapter.js";
