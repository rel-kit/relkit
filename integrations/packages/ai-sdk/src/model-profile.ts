/**
 * Model profiles for the AI SDK adapter: `aiSdkModel({ model })` binds a profile in
 * `relkit.config.ts` to a model ID that the AI SDK resolves with its global provider, so an
 * application that uses only the AI SDK binds models without installing LangChain.
 */
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderBehavior,
  defineProviderCapability,
  type ProviderAdapter,
} from "relkit/provider";

const model = defineProviderCapability("model");
const integration = defineIntegrationReference("ai-sdk");
const connectionContract = defineConnectionContract({ model: { authoredValue: "fixed" } });

/** Options for `aiSdkModel`. @experimental */
export interface AiSdkModelOptions {
  /**
   * A model ID the AI SDK's global provider resolves: `provider/model` for the AI Gateway, such as
   * `openai/gpt-5`, or the IDs of the provider set in `globalThis.AI_SDK_DEFAULT_PROVIDER`.
   */
  readonly model: string;
}

/** Model provider value bound to a profile. @experimental */
export type AiSdkModelAdapter = ProviderAdapter<typeof model, "ai-sdk-model">;

/**
 * Binds a model profile to an AI SDK model ID.
 * @param options - The model ID the AI SDK resolves.
 * @returns A `model` provider for `defineApp({ model: { default: ... } })`.
 * @example
 * ```ts
 * import { aiSdkModel } from "@relkit/ai-sdk";
 * const models = { default: aiSdkModel({ model: "openai/gpt-5" }) };
 * void models;
 * ```
 * @category Agents
 * @since 0.10.0
 * @experimental
 */
export function aiSdkModel(options: AiSdkModelOptions): AiSdkModelAdapter {
  if (typeof options?.model !== "string" || !/^[\w.-]+[/:][\w./:-]+$/u.test(options.model)) {
    throw new TypeError('aiSdkModel() needs a provider-qualified model ID, such as "openai/gpt-5"');
  }
  return defineProviderAdapter({
    integration,
    capability: model,
    adapterId: "ai-sdk-model",
    connectionContract,
    connection: { model: options.model },
    behavior: defineProviderBehavior({}),
    features: [],
  }) as AiSdkModelAdapter;
}
