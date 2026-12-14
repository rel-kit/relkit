/**
 * An agent names its `providers.ai` entry with `connection` (design D24): the scenarios of "An
 * agent names its model entry with `connection`" run through `invokeAgent`, whose model registry
 * receives the selector the descriptor keeps, and through the LangChain model profile, which reads
 * a model name beside the entry as a model on the entry's provider.
 */
import { defineAgent } from "relkit/agents";
import { s } from "relkit/schema";
import { describe, expect, test } from "vitest";
import { invokeAgent, langchain } from "../src/index.ts";
import { createLangchainModelRegistry } from "../src/model-profile-runtime.ts";
import { createTestModel } from "./test-model.ts";

const portable = {
  input: s.object({ question: s.string() }),
  output: s.object({ answer: s.string() }),
  instructions: "Answer.",
  tools: [],
  limits: { maxSteps: 2, maxToolCalls: 1, timeoutMs: 1_000 },
} as const;

/** Runs an agent and returns the selectors its model registry received. */
async function selectorsOf(agent: Parameters<typeof invokeAgent>[0]["agent"]) {
  const selectors: (string | undefined)[] = [];
  const { model } = createTestModel([{ type: "final", output: { answer: "ok" } }]);
  const answer = await invokeAgent({
    agent,
    tools: [],
    engine: { invoke: async () => ({}) },
    modelRegistry: {
      resolveModel: (selector?: string) => {
        selectors.push(selector);
        return { id: `test:${selector}`, model };
      },
    },
    input: { question: "Hi" },
  });
  expect(answer).toEqual({ answer: "ok" });
  return selectors;
}

describe("an agent's connection", () => {
  test("an agent names its entry and keeps its threads in a cache entry", async () => {
    const agent = defineAgent({
      id: "support.named",
      runtime: langchain(),
      connection: "smart",
      state: "agents",
      ...portable,
    });
    expect(agent.model).toBe("smart");
    expect(agent.stateProfile).toBe("agents");
    expect(await selectorsOf(agent)).toEqual(["smart"]);
  });

  test("a model beside the entry replaces the bound model on the entry's provider", async () => {
    const agent = defineAgent({
      id: "support.override",
      runtime: langchain(),
      connection: "smart",
      model: "gpt-5-mini",
      ...portable,
    });
    expect(await selectorsOf(agent)).toEqual(["smart:gpt-5-mini"]);
    const smart = createLangchainModelRegistry({
      connection: { model: "openai:gpt-5" },
      profile: "smart",
    });
    expect(smart.resolveModel(agent.model).model).toBe("openai:gpt-5-mini");
  });

  test("the earlier option runs on the same entry and model", async () => {
    const earlier = defineAgent({
      id: "support.earlier",
      runtime: langchain(),
      model: "default:gpt-5-mini",
      ...portable,
    });
    const named = defineAgent({
      id: "support.renamed",
      runtime: langchain(),
      connection: "default",
      model: "gpt-5-mini",
      ...portable,
    });
    expect(earlier.model).toBe(named.model);
    expect(await selectorsOf(earlier)).toEqual(["default:gpt-5-mini"]);
    expect(
      defineAgent({ id: "support.plain", runtime: langchain(), model: "default", ...portable })
        .model,
    ).toBe("default");
  });

  test("an entry and a model in one string is refused", () => {
    expect(() =>
      defineAgent({
        id: "support.joined",
        runtime: langchain(),
        // @ts-expect-error connection is a bare entry name; any string is allowed without a registry
        connection: 1,
        ...portable,
      }),
    ).toThrow("bare providers.ai entry name");
    expect(() =>
      defineAgent({
        id: "support.joined",
        runtime: langchain(),
        connection: "smart:gpt-5-mini",
        ...portable,
      }),
    ).toThrow("bare providers.ai entry name");
  });

  test("a model object in the adapter's options runs as before", async () => {
    const { model } = createTestModel([{ type: "final", output: { answer: "native" } }]);
    const agent = defineAgent({ id: "support.native", runtime: langchain({ model }), ...portable });
    expect(agent.model).toBe(model);
    await expect(
      invokeAgent({
        agent,
        tools: [],
        engine: { invoke: async () => ({}) },
        input: { question: "Hi" },
      }),
    ).resolves.toEqual({ answer: "native" });
  });

  test("connection beside the adapter's own model is refused", () => {
    const { model } = createTestModel([]);
    expect(() =>
      defineAgent({
        id: "support.both",
        runtime: langchain({ model }),
        // @ts-expect-error the adapter already has a model
        connection: "smart",
        ...portable,
      }),
    ).toThrow("already has a model");
  });
});
