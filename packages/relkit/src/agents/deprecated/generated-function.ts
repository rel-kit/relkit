/**
 * The deprecated entry point `relkit/agents/generated-function`. It re-exports, from `relkit/agents/adapter`, the
 * same values and types it published before, so code written against it keeps working; import
 * them from `relkit/agents/adapter` instead. An application's import of this path is reported as
 * `RELKIT_DEPRECATED_AGENT_SUBPATHS`, and `relkit migrate` rewrites it (rule `agents-adapter-import`).
 */
export {
  /** @deprecated Import from `relkit/agents/adapter`. */
  GENERATED_AGENT_FUNCTION_PREFIX,
  /** @deprecated Import from `relkit/agents/adapter`. */
  GENERATED_AGENT_FUNCTION_SUFFIX,
  /** @deprecated Import from `relkit/agents/adapter`. */
  GeneratedAgentFunctionUnboundError,
  /** @deprecated Import from `relkit/agents/adapter`. */
  createGeneratedAgentFunction,
  /** @deprecated Import from `relkit/agents/adapter`. */
  createGeneratedAgentFunctionEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  generatedAgentFunctionId,
  /** @deprecated Import from `relkit/agents/adapter`. */
  generatedAgentFunctionIdEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  isGeneratedAgentFunction,
  /** @deprecated Import from `relkit/agents/adapter`. */
  isGeneratedAgentFunctionEffect,
} from "../adapter.js";
export type {
  /** @deprecated Import from `relkit/agents/adapter`. */
  GeneratedAgentExecutor,
  /** @deprecated Import from `relkit/agents/adapter`. */
  GeneratedAgentFunction,
  /** @deprecated Import from `relkit/agents/adapter`. */
  GeneratedAgentFunctionMarker,
} from "../adapter.js";
