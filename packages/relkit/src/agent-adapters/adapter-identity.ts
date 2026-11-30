/** Recognizes adapter values and copies their identity onto descriptors; internal to RelKit. */
import type { AgentRuntimeAdapter, AgentRuntimeReference } from "./adapter.types.js";

/**
 * Recognizes an agent adapter value.
 * @param value - Candidate `runtime` field.
 * @returns True for values created by `defineAgentRuntime`.
 * @example isAgentRuntimeAdapter(runtime);
 * @experimental
 */
export function isAgentRuntimeAdapter(value: unknown): value is AgentRuntimeAdapter {
  if (value === null || typeof value !== "object") return false;
  const candidate = value as Partial<AgentRuntimeAdapter>;
  return (
    candidate.kind === "agent-runtime" &&
    typeof candidate.adapterId === "string" &&
    typeof candidate.integrationId === "string" &&
    candidate.protocolVersion === 1 &&
    Array.isArray(candidate.nativeOptions)
  );
}

/**
 * Copies the serializable adapter identity stored on descriptors and graph nodes.
 * @param runtime - Adapter value from `defineAgent`.
 * @returns A frozen reference without options or functions.
 * @example agentRuntimeReference(runtime).adapterId;
 * @experimental
 */
export function agentRuntimeReference(runtime: AgentRuntimeAdapter): AgentRuntimeReference {
  return Object.freeze({
    kind: "agent-runtime",
    adapterId: runtime.adapterId,
    integrationId: runtime.integrationId,
    protocolVersion: 1,
    nativeOptions: Object.freeze([...runtime.nativeOptions]),
  });
}
