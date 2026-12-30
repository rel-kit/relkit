/**
 * Runs one AI SDK agent invocation for the generated server: model from the agent's profile, tools
 * through the bridge, approvals through the run's approval handler, the thread's history from the
 * server, and text, tools and output written to the run's content sink as the run produces them.
 */
import {
  AgentAdapterError,
  createAgentToolBridge,
  type AgentRunResult,
  type AgentThreadState,
  type ResolvedAgentModel,
} from "relkit/agent-adapters";
import type { ToolDescriptor } from "relkit/tools";
import { aiSdkAgentRuntime } from "./adapter-runtime.js";
import { approvingTools, contentWriter, threadFromHistory } from "./runtime-content.js";
import type { AiSdkInvocationOptions } from "./runtime-invoke.types.js";

/**
 * Invokes an AI SDK agent once and returns its validated output.
 * @param options - Agent, input, tool source, engine, model registry, approval handler, the thread's
 * history and the run's content sink.
 * @returns The agent output.
 * @throws AgentAdapterError when the run fails, is stopped or waits for an approval nobody can give.
 * @example await invokeAgentFunction({ agent, input, tools, engine, modelRegistry });
 */
export async function invokeAgentFunction(options: AiSdkInvocationOptions): Promise<unknown> {
  const { agent } = options;
  const threadId = options.threadId ?? options.invocationId ?? crypto.randomUUID();
  const signal = options.signal ?? new AbortController().signal;
  const threads = new Map<string, AgentThreadState>();
  const history = threadFromHistory(threadId, options.messages);
  if (history !== undefined) threads.set(threadId, history);
  const bridge = createAgentToolBridge({
    agentId: agent.id,
    invocationId: options.invocationId ?? threadId,
    tools: declaredTools(options),
    engine: options.engine,
  });
  const approval = options.approval;
  const execution = aiSdkAgentRuntime.execution({
    agent: {
      ...agent,
      ...(typeof agent.model === "string" ? { model: agent.model } : {}),
    } as never,
    models: { resolve: (selector) => resolveModel(options, selector) },
    tools:
      approval === undefined ? bridge : approvingTools(bridge, { ...options, approval }, signal),
    state: {
      load: (id) => threads.get(id),
      save: (state) => void threads.set(state.threadId, state),
    },
  });
  const write = contentWriter(options.contentSink, signal);
  let result: AgentRunResult | undefined;
  let failure: AgentAdapterError | undefined;
  for await (const frame of execution.stream({ input: options.input, threadId, signal })) {
    if (frame.kind === "run-finished") result = frame.result;
    else if (frame.kind === "run-error")
      failure = new AgentAdapterError(frame.code, frame.message, { cause: frame.cause });
    else await write(frame);
  }
  if (failure !== undefined) throw failure;
  if (result?.status === "interrupted") {
    throw new AgentAdapterError("RELKIT_AGENT_RUN_PENDING", "The agent run needs an approval.");
  }
  if (result?.status !== "completed") {
    throw new AgentAdapterError("RELKIT_AGENT_RUN_FAILED", "The agent run was stopped.");
  }
  if (options.contentSink !== undefined) {
    await options.contentSink.emitOutput(result.output, signal);
    await options.contentSink.finishOutput?.(signal);
  }
  return result.output;
}

async function resolveModel(
  options: AiSdkInvocationOptions,
  selector: string | undefined,
): Promise<ResolvedAgentModel> {
  const native = options.agent.model;
  if (native !== undefined && typeof native !== "string") {
    return { id: "native:ai-sdk", profile: "native", model: native };
  }
  const profile = selector?.split(":", 1)[0] ?? "default";
  const registry = options.modelRegistry;
  if (registry === undefined) {
    if (selector === undefined) {
      throw new AgentAdapterError("RELKIT_AGENT_RUN_FAILED", "No model profile is bound.");
    }
    return { id: selector, profile, model: selector };
  }
  const selected = (await registry.resolveModel(selector)) as {
    readonly id?: unknown;
    readonly model?: unknown;
  };
  if (typeof selected?.id !== "string" || selected.model === undefined) {
    throw new AgentAdapterError("RELKIT_AGENT_RUN_FAILED", "The model profile returned no model.");
  }
  return { id: selected.id, profile, model: selected.model };
}

function declaredTools(options: AiSdkInvocationOptions): readonly ToolDescriptor<string>[] {
  const source = options.tools;
  const all: readonly ToolDescriptor<string>[] = Array.isArray(source)
    ? source
    : source instanceof Map
      ? [...source.values()]
      : Object.values(source as Readonly<Record<string, ToolDescriptor<string>>>);
  return options.agent.tools.map(({ ref }) => {
    const tool = all.find((candidate) => candidate.id === ref.id);
    if (tool === undefined) {
      throw new AgentAdapterError(
        "RELKIT_AGENT_TOOL_UNKNOWN",
        `Tool "${ref.id}" is not registered.`,
      );
    }
    return tool;
  });
}
