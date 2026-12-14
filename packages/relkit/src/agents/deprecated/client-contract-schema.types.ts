/**
 * The deprecated entry point `relkit/agents/client-contract-schema.types`. It re-exports, from `relkit/agents/adapter`, the
 * same values and types it published before, so code written against it keeps working; import
 * them from `relkit/agents/adapter` instead. An application's import of this path is reported as
 * `RELKIT_DEPRECATED_AGENT_SUBPATHS`, and `relkit migrate` rewrites it (rule `agents-adapter-import`).
 */
export type {
  /** @deprecated Import from `relkit/agents/adapter`. */
  ClientSchemaMetadata,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ClientTypeField,
} from "../adapter.js";
