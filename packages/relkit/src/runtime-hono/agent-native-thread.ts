/**
 * Derives the thread identity an agent adapter's native persistence sees, so a LangGraph
 * checkpointer or a DeepAgents bucket prefix never mixes the threads of two owners, agents,
 * applications or state epochs that chose the same public thread ID.
 */
import { digest } from "./agent-request-validation.js";
import type { AgentRequestScope } from "../agents/index.js";

/** Scope fields that identify one public thread of one agent for one owner. */
export type AgentNativeThreadScope = Pick<
  AgentRequestScope,
  "applicationId" | "environment" | "profile" | "providerEpoch" | "agentId" | "ownerScope"
>;

/**
 * Returns the native thread ID for a public thread.
 * @param scope - The request's durable agent scope.
 * @param threadId - The public thread ID the client chose.
 * @returns `relkit-thread:` followed by a SHA-256 of the scope and the thread ID.
 * @example agentNativeThreadId(resolved.scope, "support:1");
 */
export function agentNativeThreadId(scope: AgentNativeThreadScope, threadId: string): string {
  const value = digest({
    applicationId: scope.applicationId,
    environment: scope.environment,
    profile: scope.profile,
    providerEpoch: scope.providerEpoch,
    agentId: scope.agentId,
    ownerScope: scope.ownerScope,
    threadId,
  });
  return `relkit-thread:${value.slice("sha256:".length)}`;
}
