/**
 * Runs the DeepAgents guide's agent offline: a scripted model stands in for the profile's model,
 * an in-memory bucket stands in for the workspace bucket, and the in-memory LangGraph drivers keep
 * the waiting run. The run waits before it delegates, resumes after approval, and the next run on
 * the same thread lists the skill the first one wrote and reads its memory file back from the bucket.
 */
import { afterEach, expect, test } from "bun:test";
import { GraphInterruptedError, invokeAgent } from "@relkit/langchain";
import { createTestModel } from "@relkit/langchain/testing";
import { createTestBucketFake } from "@relkit/testing";
import { research } from "./research.agent.js";

const skill = "---\nname: refunds\ndescription: How to refund an order.\n---\n# Refunds\n";

// #region offline-model
// One scripted model answers for the agent and the subagent, which inherits the agent's model.
const model = createTestModel({
  script: [
    {
      type: "tool-call",
      callId: "delegate-1",
      toolId: "task",
      input: { description: "Is order o1 in stock?", subagent_type: "inventory" },
    },
    { type: "final", output: { answer: "Order o1 is in stock." } },
    {
      type: "tool-call",
      callId: "skill-1",
      toolId: "write_file",
      input: { file_path: "/skills/refunds/SKILL.md", content: skill },
    },
    {
      type: "tool-call",
      callId: "memory-1",
      toolId: "write_file",
      input: { file_path: "/AGENTS.md", content: "Customer 42 prefers email." },
    },
    { type: "final", output: { answer: "Order o1 is in stock." } },
    {
      type: "tool-call",
      callId: "recall-1",
      toolId: "read_file",
      input: { file_path: "/AGENTS.md" },
    },
    { type: "final", output: { answer: "I will email you." } },
  ],
});
// Every model profile resolves to the scripted model; nothing leaves the process.
const modelRegistry = {
  resolveModel: () => ({ id: model.modelId, model: model.languageModel }),
};
// #endregion offline-model

const bucket = createTestBucketFake({ bucketId: "support.workspace" });
afterEach(async () => {
  await Promise.all([model.close(), bucket.close()]);
});

test("the guide's DeepAgents agent waits, delegates, and keeps files on its thread, offline", async () => {
  const waiting: unknown[] = [];
  const common = {
    agent: research,
    threadId: "customer-42",
    modelRegistry,
    bucketBackend: bucket.client,
    tools: [],
    engine: { invoke: () => Promise.reject(new Error("The agent has no RelKit tools.")) },
    contentSink: {
      emitOutput: () => undefined,
      emitWaiting: (value: unknown) => void waiting.push(value),
    },
  };

  // #region interrupt
  await expect(
    invokeAgent({ ...common, input: { message: "Is order o1 in stock?" } }),
  ).rejects.toBeInstanceOf(GraphInterruptedError);

  const output = await invokeAgent({
    ...common,
    input: { decisions: [{ type: "approve" }] },
    resume: true,
  });
  // #endregion interrupt
  expect(waiting).toHaveLength(1);
  expect(waiting[0]).toMatchObject({
    requests: [{ value: { actionRequests: [{ name: "task" }] } }],
  });
  expect(output).toEqual({ answer: "Order o1 is in stock." });

  const files = bucket.inspect().map((object) => object.key);
  expect(files.some((key) => key.endsWith("/skills/refunds/SKILL.md"))).toBe(true);
  expect(files.some((key) => key.endsWith("/AGENTS.md"))).toBe(true);

  const next = await invokeAgent({ ...common, input: { message: "How will you reach me?" } });
  expect(next).toEqual({ answer: "I will email you." });
  const [recall, last] = model.calls.slice(-2).map((call) => JSON.stringify(call.request.messages));
  expect(recall).toContain("**refunds**: How to refund an order.");
  expect(last).toContain("Customer 42 prefers email.");
});
