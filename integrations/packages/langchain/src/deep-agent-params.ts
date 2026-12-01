/**
 * Converts the three options DeepAgents types more narrowly than LangChain's `createAgent`, so the
 * rest of every `createDeepAgent` call is checked against upstream's own `CreateDeepAgentParams`.
 */
import type { CreateDeepAgentParams, SubAgent } from "deepagents";

/** Model and tools as DeepAgents declares them. */
export interface DeepAgentModelAndTools {
  readonly model: NonNullable<CreateDeepAgentParams["model"]>;
  readonly tools: NonNullable<SubAgent["tools"]>;
}

/**
 * Passes RelKit's model and tools to DeepAgents. `createAgent` accepts any `LanguageModelLike` and
 * every LangChain tool, and DeepAgents hands both to it unchanged; its declarations name only
 * `BaseLanguageModel` and structured tools, which `exactOptionalPropertyTypes` makes stricter
 * still. The suites at the lower bound and at the newest version in the range run these calls.
 * @param common - Options shared with `createAgent`, with `model` and `tools`.
 * @returns The same options, with `model` and `tools` typed as DeepAgents declares them.
 */
export function deepAgentOptions<
  Options extends { readonly model: unknown; readonly tools: unknown },
>(common: Options): Omit<Options, "model" | "tools"> & DeepAgentModelAndTools {
  return common as Omit<Options, "model" | "tools"> & DeepAgentModelAndTools;
}

/**
 * Passes the agent's filesystem backend to DeepAgents. `AgentFilesystemBackend` is declared as an
 * object or a factory so that declaring an agent does not need DeepAgents' types installed.
 * @param backend - Backend from the agent, its parent or the application's bucket.
 * @returns The `backend` option, or an empty object when there is none.
 */
export function deepAgentBackend(backend: unknown): {
  readonly backend?: NonNullable<CreateDeepAgentParams["backend"]>;
} {
  return backend === undefined || backend === null
    ? {}
    : { backend: backend as NonNullable<CreateDeepAgentParams["backend"]> };
}
