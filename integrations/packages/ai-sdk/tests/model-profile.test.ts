/** `aiSdkModel()` binds a profile to an AI SDK model ID, and its runtime registry resolves overrides. */
import { expect, test } from "vitest";
import { aiSdkModel } from "../src/model-profile.js";
import { aiSdkModelRegistration, createAiSdkModelRegistry } from "../src/model-profile-runtime.js";
import { runtimeIntegration } from "../src/runtime/index.js";
import { aiSdk } from "../src/adapter.js";
import { defineAgent } from "relkit/agents";
import { s } from "relkit/schema";

test("binds a provider-qualified model ID to the model capability", () => {
  const adapter = aiSdkModel({ model: "openai/gpt-5" }) as unknown as Record<string, any>;
  expect(adapter.adapterId).toBe("ai-sdk-model");
  expect(adapter.connection).toEqual({ model: "openai/gpt-5" });
  expect(() => aiSdkModel({ model: "gpt-5" })).toThrow("provider-qualified model ID");
});

test("a profile override keeps the bound provider", () => {
  const gateway = createAiSdkModelRegistry({
    connection: { model: "openai/gpt-5" },
    profile: "default",
  });
  expect(gateway.resolveModel("default")).toEqual({ id: "openai/gpt-5", model: "openai/gpt-5" });
  expect(gateway.resolveModel("default:gpt-5-mini")).toEqual({
    id: "openai/gpt-5-mini",
    model: "openai/gpt-5-mini",
  });
  const registry = createAiSdkModelRegistry({
    connection: { model: "anthropic:claude" },
    profile: "p",
  });
  expect(registry.resolveModel("p:other").model).toBe("anthropic:other");
});

test("the runtime entry registers the model provider beside the adapter", () => {
  expect(runtimeIntegration.registrations).toContain(aiSdkModelRegistration);
  expect(runtimeIntegration.registrations.map((entry) => entry.capability)).toEqual([
    "agent-execution",
    "model",
  ]);
});

test("an agent's connection with a model runs that model on the entry's provider", () => {
  const portable = {
    input: s.object({ question: s.string() }),
    output: s.object({ answer: s.string() }),
    instructions: "Answer.",
    tools: [],
    limits: { maxSteps: 2, maxToolCalls: 1, timeoutMs: 1_000 },
  } as const;
  const agent = defineAgent({
    id: "support.override",
    runtime: aiSdk(),
    connection: "smart",
    model: "gpt-5-mini",
    ...portable,
  });
  const smart = createAiSdkModelRegistry({
    connection: { model: "openai/gpt-5" },
    profile: "smart",
  });
  expect(smart.resolveModel(agent.model).model).toBe("openai/gpt-5-mini");
  // @ts-expect-error the adapter already has a model
  const both = () =>
    defineAgent({
      id: "support.both",
      runtime: aiSdk({ model: {} }),
      connection: "smart",
      ...portable,
    });
  expect(both).toThrow("already has a model");
});
