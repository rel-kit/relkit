/**
 * A continuation request for an agent whose adapter is not LangChain is decided without loading
 * `@relkit/langchain`, so an application that uses only the AI SDK adapter, and does not install
 * LangChain, gets the server's typed refusal. LangChain's validators are mocked to record a load.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { expect, test, vi } from "vitest";
import { createOperationId } from "relkit/realtime";
import { agentRpcRoot } from "../../../packages/relkit/tests/runtime-hono/agent-rpc-support.fixture.js";
import { sdkApp, scriptedSdkModel } from "./agent-ai-sdk.fixture.js";

const langchainValidators = vi.hoisted(() => ({ loaded: 0 }));
vi.mock("@relkit/langchain/continuation-validation", () => {
  langchainValidators.loaded += 1;
  return {
    isGraphDescriptor: () => false,
    validateGraphResumeInput: async () => undefined,
    validateNativeAgentResumeInput: (_requests: unknown, value: unknown) => value,
  };
});

test("resuming a waiting thread of an aiSdk() agent does not load LangChain", async () => {
  const root = await agentRpcRoot("relkit-agent-ai-sdk-resume-");
  const threadId = "conversation:resume";
  const invocations: unknown[] = [];
  const { agent, client } = sdkApp(root, scriptedSdkModel([]), "generation-a", async (request) => {
    const trigger = request.trigger as Record<string, any>;
    invocations.push({ resume: trigger.resume === true, input: request.input });
    // Any adapter may suspend a run through its content sink; this one does on its first run.
    await trigger.contentSink.emitWaiting(
      {
        response: { type: "object" },
        requests: [{ node: "review", response: { type: "object" } }],
      },
      new AbortController().signal,
    );
    throw new Error("The run is waiting for a reply.");
  });
  await client["relkit.agent.run"]({
    agentId: agent.id,
    threadId,
    operationId: createOperationId(),
    kind: "run",
    payload: "Refund o1",
  });
  let waiting: any;
  for (let attempt = 0; attempt < 500 && waiting?.waiting === undefined; attempt += 1) {
    waiting = await client["relkit.agent.load"]({ agentId: agent.id, threadId });
    await sleep(10);
  }
  expect(waiting.thread.status).toBe("waiting");

  const resumed = client["relkit.agent.run"]({
    agentId: agent.id,
    threadId,
    operationId: createOperationId(),
    kind: "run",
    resume: true,
    waitingRevision: waiting.waiting.revision,
    payload: { approved: true },
  });
  await expect(resumed).rejects.toThrow();
  expect(langchainValidators.loaded).toBe(0);
  expect(invocations).toEqual([{ resume: false, input: { message: "Refund o1" } }]);
});
