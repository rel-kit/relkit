import {
  OpenRouterClient,
  OpenRouterDecisionModel,
  OpenRouterLanguageModel,
} from "@effect/ai-openrouter";
import { Config, Layer } from "effect";
import type { TraitsConfig } from "traits";

const layerOpenRouterClient = OpenRouterClient.layerConfig({
  apiKey: Config.redacted("OPENROUTER_API_KEY"),
});

export default {
  excludes: ["**/dist/**", "node_modules/**", "bun.lock"],
  layerDecisionModel: OpenRouterDecisionModel.layer({ model: "~typesafe/jev-latest" }).pipe(
    Layer.provide(layerOpenRouterClient),
  ),
  layerLanguageModel: OpenRouterLanguageModel.layer({
    model: "openai/gpt-6.1-sol",
    config: { strictJsonSchema: true, reasoning: { effort: "low" } },
  }).pipe(Layer.provide(layerOpenRouterClient)),
} satisfies TraitsConfig;
