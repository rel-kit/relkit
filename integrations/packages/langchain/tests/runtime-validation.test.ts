/** Exercises native runtime validation behavior through the integration owner, preserving the original assertions and scoped test fixtures. */
import { defineAgent } from "relkit/agents";
import { langchain } from "../src/index.ts";
import { describe, expect, test } from "vitest";
import { defineFunction } from "relkit/functions";
import {
  completeSpan,
  runInExecutionContext,
  SpanRuntime,
  startRootSpan,
  type SpanLifecycle,
} from "relkit/invocation";
import { s } from "relkit/schema";
import { defineTool } from "relkit/tools";
import { invokeAgent, type AgentRuntimeOptions } from "../src/index.ts";
import { ApprovalRequiredError } from "relkit/agents";
import { createHangingTestModel, createTestModel, type TestModelTurn } from "./test-model.ts";

function setup(
  turns: readonly TestModelTurn[],
  options: { write?: boolean; maxSteps?: number; maxToolCalls?: number } = {},
) {
  const invocations: unknown[] = [];
  const lookup = defineFunction({
    id: "orders.lookup",
    input: s.object({ id: s.string() }),
    output: s.object({ state: s.string() }),
    handler: async (input) => ({ state: input.id === "known" ? "ready" : "missing" }),
  });
  const tool = defineTool({
    id: "orders.lookup.tool",
    target: lookup,
    description: "Look up an order.",
    sideEffect: options.write ? "write" : "read",
    approval: options.write ? "on-write" : "never",
  });
  const agent = defineAgent({
    id: "support.order",
    runtime: langchain(),
    input: s.object({ question: s.string() }),
    output: s.object({ answer: s.string() }),
    model: "default",
    instructions: "Answer order questions.",
    tools: [tool],
    limits: {
      maxSteps: options.maxSteps ?? 3,
      maxToolCalls: options.maxToolCalls ?? 2,
      timeoutMs: 1_000,
    },
  });
  const model = createTestModel(turns);
  const runtime: AgentRuntimeOptions = {
    agent,
    modelRegistry: { resolveModel: () => ({ id: "default", model: model.model }) },
    tools: [tool],
    engine: {
      invoke: async (request) => {
        invocations.push(request);
        await request.progressSink?.emit(
          { stage: "lookup" },
          request.signal ?? new AbortController().signal,
        );
        return { state: "ready" };
      },
    },
  };
  return { runtime, calls: model.calls, invocations };
}

describe("bounded agent runtime", () => {
  test(
    "returns safe errors for unlisted tools and rejects pending approval",
    caseReturnsSafeErrorsForUnlistedToolsAnd,
  );

  test(
    "enforces final validation, step limits, and cancellation",
    caseEnforcesFinalValidationStepLimitsAndCancellation,
  );
});

/** Verifies that returns safe errors for unlisted tools and rejects pending approval.
 * @returns Completion after fixture assertions and owned cleanup settle.
 */
async function caseReturnsSafeErrorsForUnlistedToolsAnd() {
  const unknown = setup([
    { type: "tool-call", callId: "call-1", toolId: "orders.other.tool", input: {} },
    { type: "final", output: { answer: "I cannot access that tool." } },
  ]);
  await expect(invokeAgent({ ...unknown.runtime, input: { question: "Help" } })).resolves.toEqual({
    answer: "I cannot access that tool.",
  });
  expect(unknown.invocations).toHaveLength(0);
  const pending = setup(
    [
      {
        type: "tool-call",
        callId: "call-1",
        toolId: "orders.lookup.tool",
        input: { id: "known" },
      },
    ],
    { write: true },
  );
  await expect(
    invokeAgent({
      ...pending.runtime,
      input: { question: "Change it" },
      invocationId: "inv-1",
    }),
  ).rejects.toBeInstanceOf(ApprovalRequiredError);
  expect(pending.invocations).toHaveLength(0);
  const approved = setup(
    [
      {
        type: "tool-call",
        callId: "call-1",
        toolId: "orders.lookup.tool",
        input: { id: "known" },
      },
      { type: "final", output: { answer: "Approved." } },
    ],
    { write: true },
  );
  await expect(
    invokeAgent({
      ...approved.runtime,
      input: { question: "Change it" },
      approval: () => "approved",
    }),
  ).resolves.toEqual({ answer: "Approved." });
  expect(approved.invocations).toHaveLength(1);
}

/** Verifies that enforces final validation, step limits, and cancellation.
 * @returns Completion after fixture assertions and owned cleanup settle.
 */
async function caseEnforcesFinalValidationStepLimitsAndCancellation() {
  const invalid = setup([{ type: "final", output: { wrong: true } }]);
  await expect(
    invokeAgent({ ...invalid.runtime, input: { question: "Hi" } }),
  ).rejects.toMatchObject({
    code: "RELKIT_AGENT_OUTPUT_VALIDATION",
  });
  const limited = setup(
    [
      {
        type: "tool-call",
        callId: "call-1",
        toolId: "orders.lookup.tool",
        input: { id: "known" },
      },
      {
        type: "tool-call",
        callId: "call-2",
        toolId: "orders.lookup.tool",
        input: { id: "known" },
      },
    ],
    { maxSteps: 2, maxToolCalls: 4 },
  );
  await expect(
    invokeAgent({ ...limited.runtime, input: { question: "Hi" } }),
  ).rejects.toMatchObject({
    code: "RELKIT_AGENT_STEP_LIMIT",
  });
  const controller = new AbortController();
  controller.abort();
  const cancelled = setup([{ type: "final", output: { answer: "never" } }]);
  await expect(
    invokeAgent({ ...cancelled.runtime, input: { question: "Hi" }, signal: controller.signal }),
  ).rejects.toMatchObject({ code: "RELKIT_AGENT_CANCELLED" });
  expect(cancelled.calls).toHaveLength(0);
  const timeout = setup([]);
  const hanging = createHangingTestModel();
  const stalled = {
    ...timeout.runtime,
    modelRegistry: {
      resolveModel: () => ({ id: "default", model: hanging.model }),
    },
  };
  await expect(
    invokeAgent({ ...stalled, input: { question: "Hi" }, timeoutMs: 0 }),
  ).rejects.toMatchObject({ code: "RELKIT_AGENT_TIMEOUT" });
}
