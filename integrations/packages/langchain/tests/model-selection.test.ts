/** Exercises native model selection behavior through the integration owner, preserving the original assertions and scoped test fixtures. */
import { defineAgent } from "relkit/agents";
import { langchain } from "../src/index.ts";
import { describe, expect, test } from "vitest";
import { Effect } from "effect";
import { isAgentDescriptor } from "../src/define-agent-validation.js";
import {
  normalizeModelSelectorEffect,
  parseModelProviderConfiguration,
  parseModelProviderConfigurationEffect,
  resolveModelSelector,
  resolveModelSelectorEffect,
} from "relkit/agents/model-selection";
import { s } from "relkit/schema";

const configuration = parseModelProviderConfiguration({
  defaultProvider: "openai",
  defaultModel: "gpt-5-mini",
  openai: {},
  anthropic: { defaultModel: "claude-sonnet-4-5" },
});

describe("serializable agent model selection", () => {
  test(
    "resolves omitted, provider-default, and exact selectors",
    caseResolvesOmittedProviderDefaultAndExactSelectors,
  );

  test(
    "keeps model selection optional and accepts native models",
    caseKeepsModelSelectionOptionalAndAcceptsNative,
  );

  test(
    "fails safely for unknown and incomplete provider defaults",
    caseFailsSafelyForUnknownAndIncompleteProvider,
  );

  test(
    "exposes tagged Effect failures while preserving the synchronous errors",
    caseExposesTaggedEffectFailuresWhilePreservingThe,
  );
});

/** Verifies that resolves omitted, provider-default, and exact selectors.
 * @returns Completion after fixture assertions and owned cleanup settle.
 */
function caseResolvesOmittedProviderDefaultAndExactSelectors() {
  expect(resolveModelSelector(undefined, configuration)).toEqual({
    provider: "openai",
    model: "gpt-5-mini",
    id: "openai:gpt-5-mini",
  });
  expect(resolveModelSelector("anthropic", configuration)).toEqual({
    provider: "anthropic",
    model: "claude-sonnet-4-5",
    id: "anthropic:claude-sonnet-4-5",
  });
  expect(resolveModelSelector("openai:gpt-4.1", configuration)).toEqual({
    provider: "openai",
    model: "gpt-4.1",
    id: "openai:gpt-4.1",
  });
}

/** Verifies that keeps model selection optional and accepts native models.
 * @returns Completion after fixture assertions and owned cleanup settle.
 */
function caseKeepsModelSelectionOptionalAndAcceptsNative() {
  const omitted = defineAgent({
    id: "support.omitted",
    runtime: langchain(),
    input: s.string(),
    output: s.string(),
    instructions: "Answer safely.",
    tools: [],
    limits: { maxSteps: 1, maxToolCalls: 1, timeoutMs: 1000 },
  });
  const selected = defineAgent({
    id: "support.selected",
    runtime: langchain(),
    input: s.string(),
    output: s.string(),
    model: "openai:gpt-4.1",
    instructions: "Answer safely.",
    tools: [],
    limits: { maxSteps: 1, maxToolCalls: 1, timeoutMs: 1000 },
  });
  expect(Object.hasOwn(omitted, "model")).toBe(false);
  expect(selected.model).toBe("openai:gpt-4.1");
  expect(isAgentDescriptor(omitted)).toBe(true);
  const native = { invoke: async () => ({ content: "ok" }) };
  const direct = defineAgent({
    id: "support.live",
    runtime: langchain({ model: native }),
    input: s.string(),
    output: s.string(),
    instructions: "Answer safely.",
    tools: [],
    limits: { maxSteps: 1, maxToolCalls: 1, timeoutMs: 1000 },
  });
  expect(direct.model).toBe(native);
  expect(Object.isFrozen(native)).toBe(false);
}

/** Verifies that fails safely for unknown and incomplete provider defaults.
 * @returns Completion after fixture assertions and owned cleanup settle.
 */
function caseFailsSafelyForUnknownAndIncompleteProvider() {
  expect(() => resolveModelSelector("missing", configuration)).toThrow("is not configured");
  const incomplete = parseModelProviderConfiguration({
    defaultProvider: "openai",
    defaultModel: "gpt-5-mini",
    openai: {},
  });
  expect(() => resolveModelSelector("openai", incomplete)).toThrow("no default model");
}

/** Verifies that exposes tagged Effect failures while preserving the synchronous errors.
 * @returns Completion after fixture assertions and owned cleanup settle.
 */
function caseExposesTaggedEffectFailuresWhilePreservingThe() {
  expect(Effect.runSync(normalizeModelSelectorEffect("openai:gpt"))).toBe("openai:gpt");
  expect(
    Effect.runSync(
      parseModelProviderConfigurationEffect({
        defaultProvider: "openai",
        defaultModel: "gpt",
        openai: {},
      }),
    ),
  ).toEqual({ defaultProvider: "openai", defaultModel: "gpt", providers: { openai: {} } });
  const failure = Effect.runSync(Effect.flip(resolveModelSelectorEffect("missing", configuration)));
  expect(failure).toMatchObject({
    _tag: "ModelSelectionEffectError",
    code: "RELKIT_MODEL_PROVIDER_UNKNOWN",
  });
  expect(
    Effect.runSync(
      resolveModelSelectorEffect("missing", configuration).pipe(
        Effect.catchTag("ModelSelectionEffectError", (error) => Effect.succeed(error.code)),
      ),
    ),
  ).toBe("RELKIT_MODEL_PROVIDER_UNKNOWN");
}
