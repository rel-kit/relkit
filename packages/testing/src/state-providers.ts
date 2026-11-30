/** Supplies local realtime and agent-state providers without selecting a native agent engine. */
import type { AgentStateProvider } from "relkit/contracts";
import { createLocalAgentStateProvider, createLocalRealtimeProvider } from "relkit/providers-local";
import type { RealtimeProvider } from "relkit/realtime/provider";

/**
 * Constructs the native local realtime provider at an explicit test root.
 * @param root - Explicit source project or persistence root.
 * @returns The unchanged native provider boundary.
 */
export function createTestRealtimeProvider(root: string): RealtimeProvider {
  return createLocalRealtimeProvider(root);
}

/**
 * Constructs the native local agent state provider at an explicit test root.
 * @param root - Explicit source project or persistence root.
 * @returns The unchanged native provider boundary.
 */
export function createTestAgentStateProvider(root: string): AgentStateProvider {
  return createLocalAgentStateProvider(root);
}
