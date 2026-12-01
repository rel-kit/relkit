/**
 * Builds the AI SDK mock model the conformance suite scripts: each neutral turn answers one model
 * call, generated in one piece or streamed in the pieces the turn names.
 */
import type { AgentConformanceTurn } from "@relkit/testing/agents-conformance";
import { MockLanguageModelV4, convertArrayToReadableStream } from "ai/test";

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};
const finishReason = { unified: "tool-calls" as const, raw: undefined };

/**
 * Creates a mock AI SDK model that plays the scripted turns in order.
 * @param turns - Neutral scripted turns.
 * @returns A model answering `generateText` and `streamText` calls.
 */
export function scriptedModel(turns: readonly AgentConformanceTurn[]): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    doGenerate: turns.map((turn) => ({
      content: [
        ...(turn.text === undefined ? [] : [{ type: "text" as const, text: turn.text }]),
        ...toolCalls(turn),
      ],
      finishReason,
      usage,
      warnings: [],
    })),
    doStream: turns.map((turn) => ({ stream: convertArrayToReadableStream(streamParts(turn)) })),
  });
}

function toolCalls(turn: AgentConformanceTurn) {
  return (turn.toolCalls ?? []).map((call) => ({
    type: "tool-call" as const,
    toolCallId: call.id,
    toolName: call.name,
    input: JSON.stringify(call.input),
  }));
}

function streamParts(turn: AgentConformanceTurn) {
  const deltas = turn.textDeltas ?? (turn.text === undefined ? [] : [turn.text]);
  return [
    { type: "stream-start" as const, warnings: [] },
    ...(deltas.length === 0
      ? []
      : [
          { type: "text-start" as const, id: "text-1" },
          ...deltas.map((delta) => ({ type: "text-delta" as const, id: "text-1", delta })),
          { type: "text-end" as const, id: "text-1" },
        ]),
    ...toolCalls(turn),
    { type: "finish" as const, finishReason, usage },
  ];
}
