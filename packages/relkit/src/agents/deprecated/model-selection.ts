/**
 * The deprecated entry point `relkit/agents/model-selection`. It re-exports, from `relkit/agents/adapter`, the
 * same values and types it published before, so code written against it keeps working; import
 * them from `relkit/agents/adapter` instead. An application's import of this path is reported as
 * `RELKIT_DEPRECATED_AGENT_SUBPATHS`, and `relkit migrate` rewrites it (rule `agents-adapter-import`).
 */
export {
  /** @deprecated Import from `relkit/agents/adapter`. */
  ModelSelectionEffectError,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ModelSelectionError,
  /** @deprecated Import from `relkit/agents/adapter`. */
  normalizeModelSelector,
  /** @deprecated Import from `relkit/agents/adapter`. */
  normalizeModelSelectorEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  parseModelProviderConfiguration,
  /** @deprecated Import from `relkit/agents/adapter`. */
  parseModelProviderConfigurationEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  resolveModelSelector,
  /** @deprecated Import from `relkit/agents/adapter`. */
  resolveModelSelectorEffect,
} from "../adapter.js";
export type {
  /** @deprecated Import from `relkit/agents/adapter`. */
  ModelProviderConfiguration,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ModelSelectionErrorCode,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ResolvedModelSelection,
} from "../adapter.js";
