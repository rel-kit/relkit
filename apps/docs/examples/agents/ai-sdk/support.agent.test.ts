/**
 * Runs the AI SDK guide's agent offline, as the generated server runs it: the entry's model ID
 * resolves to a mock model through the AI SDK's global provider, the refund waits for an approval,
 * and the answer streams to the run's content sink as the model produces it.
 */
import { afterEach, expect, test } from "bun:test";
import { createAiSdkModelRegistry, invokeAgentFunction } from "@relkit/ai-sdk/runtime";
import { customProvider } from "ai";
import { MockLanguageModelV4, convertArrayToReadableStream } from "ai/test";
import type { BrowserMessage } from "relkit/contracts";
import { providers } from "./models.js";
import { refund as refundOrder, refunded } from "./refund-order.function.js";
import { refund } from "./refund-order.tool.js";
import { defineTool } from "relkit/tools";
import { support } from "./support.agent.js";

// Outside a started app the names the agent and the tool hold are not bound, so the test gives
// the tool its function itself, with the guide tool's options and the stored ID the app binds.
const refundTool = defineTool({
  id: "orders.refund",
  target: refundOrder,
  description: refund.description,
  sideEffect: "write",
  approval: "always",
});

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};
const finish = {
  type: "finish" as const,
  finishReason: { unified: "tool-calls" as const, raw: undefined },
  usage,
};
const toolCall = (toolCallId: string, toolName: string, input: unknown) => ({
  type: "tool-call" as const,
  toolCallId,
  toolName,
  input: JSON.stringify(input),
});

// #region offline-model
const scripted = new MockLanguageModelV4({
  doStream: [
    {
      stream: convertArrayToReadableStream([
        toolCall("call-1", "orders_refund", { orderId: "o1" }),
        finish,
      ]),
    },
    {
      stream: convertArrayToReadableStream([
        { type: "text-start", id: "t" },
        { type: "text-delta", id: "t", delta: "Order o1 " },
        { type: "text-delta", id: "t", delta: "is refunded." },
        { type: "text-end", id: "t" },
        toolCall("call-2", "relkit_output", { value: { answer: "Order o1 is refunded." } }),
        finish,
      ]),
    },
  ],
});
// Every model ID the app's entries bind resolves to the scripted model; nothing leaves the process.
globalThis.AI_SDK_DEFAULT_PROVIDER = customProvider({
  languageModels: { "openai/gpt-5": scripted },
});
// #endregion offline-model

afterEach(() => {
  globalThis.AI_SDK_DEFAULT_PROVIDER = undefined;
});

test("the guide's agent refunds after approval and streams its answer, offline", async () => {
  const approvals: string[] = [];
  const messages: BrowserMessage[] = [];
  const output = await invokeAgentFunction({
    agent: { ...support, tools: [refundTool] },
    input: { message: "Please refund order o1." },
    modelRegistry: createAiSdkModelRegistry({
      connection: { model: String(providers.ai.default.connection.model) },
      profile: "default",
    }),
    tools: [refundTool],
    engine: {
      invoke: async ({ functionId, input }) => {
        expect(functionId).toBe(refundOrder.id);
        return refundOrder.handler(input as { orderId: string }, {} as never);
      },
    },
    approval: async (pending) => {
      approvals.push(pending.toolId);
      return "approved" as const;
    },
    contentSink: {
      emitOutput: () => undefined,
      emitMessage: (message) => void messages.push(message),
    },
  });
  expect(output).toEqual({ answer: "Order o1 is refunded." });
  expect(approvals).toEqual(["orders.refund"]);
  expect(refunded).toEqual(["o1"]);
  expect(messages.map((message) => message.parts[0])).toMatchObject([
    { text: "Order o1 ", state: "streaming" },
    { text: "Order o1 is refunded.", state: "streaming" },
    { text: "Order o1 is refunded.", state: "complete" },
  ]);
});
