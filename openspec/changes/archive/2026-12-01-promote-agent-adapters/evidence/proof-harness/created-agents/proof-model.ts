/** A scripted model whose next turn depends only on the messages, so a restarted server continues it. */
import type { CallbackManagerForLLMRun } from "@langchain/core/callbacks/manager";
import {
  BaseChatModel,
  type BaseChatModelParams,
  type BindToolsInput,
} from "@langchain/core/language_models/chat_models";
import { AIMessage, type BaseMessage } from "@langchain/core/messages";
import type { ChatResult } from "@langchain/core/outputs";
import { tool } from "langchain";
import { z } from "zod";

class ProofModel extends BaseChatModel {
  constructor() {
    super({} satisfies BaseChatModelParams);
  }
  _llmType(): string {
    return "proof";
  }
  override bindTools(_tools: BindToolsInput[]): this {
    return this;
  }
  override async _generate(
    messages: BaseMessage[],
    _options?: this["ParsedCallOptions"],
    _runManager?: CallbackManagerForLLMRun,
  ): Promise<ChatResult> {
    const done = messages.some((message) => message.getType() === "tool");
    const call = done
      ? { name: "relkit_output", args: { value: { answer: "finished" } }, id: "output-1" }
      : { name: "danger", args: { value: "approved" }, id: "danger-1" };
    const message = new AIMessage({ content: "", tool_calls: [{ ...call, type: "tool_call" }] });
    return { generations: [{ text: "", message }], llmOutput: {} };
  }
}

export const createProofModel = (): BaseChatModel => new ProofModel();

export const danger = tool(async ({ value }: { readonly value: string }) => `done:${value}`, {
  name: "danger",
  description: "Perform an action that needs approval.",
  schema: z.object({ value: z.string() }),
});
