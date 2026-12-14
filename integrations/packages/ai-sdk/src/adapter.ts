/**
 * The Vercel AI SDK agent adapter. `aiSdk({ ... })` is the value an agent's `runtime` field holds; it
 * imports nothing from the AI SDK, so declaring an agent loads no SDK.
 */
import { defineAgentRuntime, type AgentRuntimeAdapter } from "relkit/agent-adapters";

/** AI SDK-native options accepted by `aiSdk({ ... })`. */
export interface AiSdkAgentOptions {
  /** An AI SDK language model; omitted resolves the agent's model profile. Ties the agent to this adapter. */
  readonly model?: object;
}

/** Descriptor fields the AI SDK adapter adds to an agent. */
export interface AiSdkNativeFields {
  readonly model?: object | string;
}

/** Value returned by `aiSdk({ ... })`; `Model` is the language model its options hold, if any, so
 * `defineAgent` can tell that such an agent names no `connection`. */
export type AiSdkRuntime<Model extends object | undefined = object | undefined> =
  AgentRuntimeAdapter<"ai-sdk", { readonly model?: Model }, AiSdkNativeFields>;

/**
 * Selects the Vercel AI SDK to execute an agent.
 * @param options - AI SDK-native extras; each one ties the agent to this adapter.
 * @returns The adapter value for `defineAgent({ runtime })`.
 * @example
 * ```ts
 * import { aiSdk } from "@relkit/ai-sdk";
 * import { defineAgent } from "relkit/agents";
 * import { s } from "relkit/schema";
 *
 * const support = defineAgent({
 *   id: "support",
 *   runtime: aiSdk(),
 *   model: "default",
 *   input: s.object({ message: s.string() }),
 *   output: s.object({ answer: s.string() }),
 *   instructions: "Reply briefly.",
 *   tools: [],
 *   limits: { maxSteps: 4, maxToolCalls: 2, timeoutMs: 30_000 },
 * });
 * void support;
 * ```
 * @category Agents
 * @since 0.9.0
 */
export function aiSdk<const Model extends object | undefined = undefined>(
  options: AiSdkAgentOptions & { readonly model?: Model } = {},
): AiSdkRuntime<Model> {
  if (options === null || typeof options !== "object") {
    throw new TypeError("aiSdk() options must be an object");
  }
  if (
    options.model !== undefined &&
    (options.model === null || typeof options.model !== "object")
  ) {
    throw new TypeError("aiSdk() model must be an AI SDK language model");
  }
  return defineAgentRuntime<"ai-sdk", { readonly model?: Model }, AiSdkNativeFields>({
    adapterId: "ai-sdk",
    integrationId: "ai-sdk",
    options,
    nativeOptions: options.model === undefined ? [] : ["model"],
    extend: () => (options.model === undefined ? {} : { model: options.model }),
  });
}
