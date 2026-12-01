/**
 * The LangChain chat model the conformance suite scripts: each neutral turn answers one model call,
 * returned whole by `invoke` or streamed by `stream` in the pieces the turn names, with its tool calls
 * in the last chunk. Plain class fields only, so Node runs this file with type stripping.
 */
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { AIMessage, AIMessageChunk, type BaseMessage } from "@langchain/core/messages";
import { ChatGenerationChunk, type ChatResult } from "@langchain/core/outputs";
import type { AgentConformanceTurn } from "@relkit/testing/agents-conformance";

/** A chat model that plays scripted turns in order. */
export class ScriptedChatModel extends BaseChatModel {
  turns: readonly AgentConformanceTurn[];
  index = 0;

  constructor(turns: readonly AgentConformanceTurn[]) {
    super({});
    this.turns = turns;
  }

  _llmType(): string {
    return "relkit-scripted";
  }

  bindTools(): this {
    return this;
  }

  async _generate(_messages: BaseMessage[]): Promise<ChatResult> {
    const turn = this.next();
    const text = turn.text ?? "";
    const message = new AIMessage({ content: text, tool_calls: toolCalls(turn) });
    return { generations: [{ text, message }] };
  }

  async *_streamResponseChunks(_messages: BaseMessage[]): AsyncGenerator<ChatGenerationChunk> {
    const turn = this.next();
    for (const delta of turn.textDeltas ?? (turn.text === undefined ? [] : [turn.text])) {
      yield new ChatGenerationChunk({
        text: delta,
        message: new AIMessageChunk({ content: delta }),
      });
    }
    const calls = turn.toolCalls ?? [];
    if (calls.length === 0) return;
    yield new ChatGenerationChunk({
      text: "",
      message: new AIMessageChunk({
        content: "",
        tool_call_chunks: calls.map((call, index) => ({
          type: "tool_call_chunk" as const,
          id: call.id,
          name: call.name,
          args: JSON.stringify(call.input),
          index,
        })),
      }),
    });
  }

  next(): AgentConformanceTurn {
    const turn = this.turns[this.index];
    if (turn === undefined) throw new Error("The scripted model has no turn left.");
    this.index += 1;
    return turn;
  }
}

function toolCalls(turn: AgentConformanceTurn) {
  return (turn.toolCalls ?? []).map((call) => ({
    type: "tool_call" as const,
    id: call.id,
    name: call.name,
    args: call.input as Record<string, unknown>,
  }));
}
