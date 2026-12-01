/**
 * Runtime half of the LangChain adapter for the shared agent loop: one model turn streams a
 * LangChain chat model with the bridged tools bound, passing text on as the model produces it;
 * RelKit's loop owns everything else.
 */
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import {
  AIMessage,
  AIMessageChunk,
  HumanMessage,
  SystemMessage,
  ToolMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import {
  createAgentAdapterRuntime,
  type AgentAdapterRuntime,
  type AgentThreadMessage,
  type AgentToolDefinition,
} from "relkit/agent-adapters";

interface ChatRunnable {
  readonly invoke: BaseChatModel["invoke"];
  readonly stream?: BaseChatModel["stream"];
}

interface ToolBindingModel extends ChatRunnable {
  readonly bindTools?: (tools: readonly unknown[]) => ChatRunnable;
}

/**
 * The LangChain adapter's runtime half, used by the shared agent loop and the conformance suite.
 * @example const execution = langchainAgentRuntime.execution(context);
 * @experimental
 */
export const langchainAgentRuntime: AgentAdapterRuntime<"langchain"> = createAgentAdapterRuntime({
  adapterId: "langchain",
  turn: async function* ({ model, messages, tools, signal }) {
    const chat = await chatModel(model.model);
    const bound = chat.bindTools?.(tools.map(toolSpec)) ?? chat;
    const input = messages.map(nativeMessage);
    let response: AIMessageChunk | AIMessage | undefined;
    if (bound.stream === undefined) {
      response = await bound.invoke(input, { signal });
      const text = contentText(response.content);
      if (text !== "") yield { kind: "text", delta: text };
    } else {
      for await (const chunk of await bound.stream(input, { signal })) {
        const delta = contentText(chunk.content);
        if (delta !== "") yield { kind: "text", delta };
        response = response === undefined ? chunk : (response as AIMessageChunk).concat(chunk);
      }
    }
    for (const [index, call] of (response?.tool_calls ?? []).entries())
      yield {
        kind: "tool-call",
        call: { toolCallId: call.id ?? `call-${index}`, name: call.name, input: call.args },
      };
  },
});

async function chatModel(model: unknown): Promise<ToolBindingModel> {
  if (typeof model === "string") {
    const { initChatModel } = await import("langchain/chat_models/universal");
    return (await initChatModel(model)) as unknown as ToolBindingModel;
  }
  if (model !== null && typeof model === "object" && "invoke" in model) {
    return model as ToolBindingModel;
  }
  throw new TypeError("The LangChain adapter needs a LangChain chat model or a model name");
}

function toolSpec(tool: AgentToolDefinition) {
  return {
    type: "function",
    function: { name: tool.name, description: tool.description, parameters: tool.inputSchema },
  };
}

function nativeMessage(message: AgentThreadMessage): BaseMessage {
  switch (message.role) {
    case "system":
      return new SystemMessage(message.content);
    case "user":
      return new HumanMessage(message.content);
    case "tool":
      return new ToolMessage({ content: message.content, tool_call_id: message.toolCallId });
    case "assistant":
      return new AIMessage({
        content: message.content,
        tool_calls: (message.toolCalls ?? []).map((call) => ({
          id: call.toolCallId,
          name: call.name,
          args: (call.input ?? {}) as Record<string, unknown>,
          type: "tool_call" as const,
        })),
      });
  }
}

function contentText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) =>
      part !== null &&
      typeof part === "object" &&
      typeof (part as { text?: unknown }).text === "string"
        ? (part as { text: string }).text
        : "",
    )
    .join("");
}
