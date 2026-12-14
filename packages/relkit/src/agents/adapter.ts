/**
 * The entry point `relkit/agents/adapter`: everything the agent integrations (`@relkit/langchain`,
 * `@relkit/ai-sdk`) take from the agents area, in one path. It re-exports the modules that the
 * earlier per-file `relkit/agents/<file>` paths published, so every value and type keeps its
 * identity; those paths now re-export from here and are deprecated. Only RelKit's own packages
 * import it: applications import `relkit/agents`.
 */
export * from "./agent-client.js";
export * from "./agent-telemetry.js";
export * from "./agent-validation.js";
export * from "./agent-validation-schema.js";
export * from "./agent-validation-value.js";
export * from "./approval.js";
export * from "./capture-policy.js";
export * from "./client-contract-schema.types.js";
export * from "./define-agent-error.js";
export * from "./define-agent-limits.js";
export * from "./define-agent-support.js";
export * from "./generated-function.js";
export * from "./model-selection.js";
export * from "./observability.js";
export * from "./runtime-events.js";
export * from "./state.types.js";
