/**
 * An `aiSdk()` agent through the server the generated application mounts: it runs and streams its
 * text token by token to an AG-UI client, continues its thread from the `agent-state` profile after
 * the server restarts, waits for an approval and continues once it is given, and stops on request.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { expect, test } from "vitest";
import { AGENT_CAPABILITY_HEADER, AGENT_CAPABILITY_VALUE } from "relkit/contracts";
import { createOperationId } from "relkit/realtime";
import { agentRpcRoot } from "../../../packages/relkit/tests/runtime-hono/agent-rpc-support.fixture.js";
import { answer, refunds, scriptedSdkModel, sdkApp } from "./agent-ai-sdk.fixture.js";

const agentId = "support.sdk";

async function waitFor(client: any, threadId: string, done: (snapshot: any) => boolean) {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const snapshot = await client["relkit.agent.load"]({ agentId, threadId });
    if (done(snapshot)) return snapshot;
    await sleep(10);
  }
  throw new Error(`Agent thread ${threadId} did not reach the expected state.`);
}

const idle = (snapshot: any) => snapshot.thread.status === "idle";

test("streams text as the model produces it and continues the thread after a restart", async () => {
  const root = await agentRpcRoot("relkit-agent-ai-sdk-");
  const threadId = "conversation:stream";
  const first = scriptedSdkModel([
    { text: ["Order ", "o1 ", "shipped."], calls: [answer("call-1", "shipped")] },
  ]);
  const before = sdkApp(root, first, "generation-a");
  const response = await before.app.request(
    `http://relkit.test/_relkit/v1/agents/${agentId}/ag-ui`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://relkit.test",
        "x-relkit-identity-scope": "viewer",
        "x-relkit-session-epoch": "session",
        "x-relkit-operation-id": createOperationId(),
        [AGENT_CAPABILITY_HEADER]: AGENT_CAPABILITY_VALUE,
      },
      body: JSON.stringify({
        threadId,
        runId: "external-run",
        state: {},
        messages: [{ id: "message-1", role: "user", content: "Where is o1?" }],
        tools: [],
        context: [],
      }),
    },
  );
  expect(response.status).toBe(200);
  const events = (await response.text())
    .split("\n")
    .filter((line) => line.startsWith("data: {"))
    .map((line) => JSON.parse(line.slice(6)) as Record<string, unknown>);
  const streamed = events.find((event) => event.delta === "Order ");
  const text = events
    .filter((event) => event.messageId === streamed?.messageId)
    .map((event) => `${String(event.type)}:${String(event.delta ?? "")}`);
  expect(text).toEqual([
    "TEXT_MESSAGE_START:",
    "TEXT_MESSAGE_CONTENT:Order ",
    "TEXT_MESSAGE_CONTENT:o1 ",
    "TEXT_MESSAGE_CONTENT:shipped.",
    "TEXT_MESSAGE_END:",
  ]);
  expect(events.at(-1)).toMatchObject({ type: "RUN_FINISHED" });
  await waitFor(before.client, threadId, idle);

  const second = scriptedSdkModel([{ calls: [answer("call-2", "o2 is packed")] }]);
  const after = sdkApp(root, second, "generation-b");
  await after.client["relkit.agent.run"]({
    agentId,
    threadId,
    operationId: createOperationId(),
    kind: "run",
    payload: "And o2?",
  });
  const settled = await waitFor(after.client, threadId, idle);
  const prompt = JSON.stringify(second.doStreamCalls[0]?.prompt);
  expect(prompt).toContain("Where is o1?");
  expect(prompt).toContain("Order o1 shipped.");
  expect(prompt).toContain("And o2?");
  expect(settled.currentRuns.map((run: { status: string }) => run.status)).toEqual([
    "succeeded",
    "succeeded",
  ]);
  expect(JSON.stringify(settled.currentMessages)).toContain("o2 is packed");
});

test("a tool that needs approval waits for the client's decision, then runs once", async () => {
  const root = await agentRpcRoot("relkit-agent-ai-sdk-");
  const threadId = "conversation:approval";
  refunds.length = 0;
  const model = scriptedSdkModel([
    { calls: [{ id: "call-1", name: "orders_refund", input: { id: "o1" } }] },
    { text: ["Refunded."], calls: [answer("call-2", "refunded")] },
  ]);
  const { client } = sdkApp(root, model, "generation-a");
  const accepted = await client["relkit.agent.run"]({
    agentId,
    threadId,
    operationId: createOperationId(),
    kind: "run",
    payload: "Refund o1",
  });
  const waiting = await waitFor(
    client,
    threadId,
    (snapshot) => snapshot.thread.status === "approval-interrupted",
  );
  expect(refunds).toEqual([]);
  expect(waiting.approvals).toHaveLength(1);
  const approvalId = waiting.approvals[0].approvalId as string;
  await client["relkit.agent.control"]({
    agentId,
    threadId,
    operationId: createOperationId(),
    kind: "approve",
    payload: { decisions: { [approvalId]: "approve" } },
  });
  const settled = await waitFor(client, threadId, idle);
  expect(refunds).toEqual([{ id: "o1" }]);
  expect(settled.currentRuns).toMatchObject([
    { runId: accepted.runId, status: "approval-interrupted" },
    { status: "succeeded" },
  ]);
  expect(settled.approvals).toMatchObject([{ approvalId, status: "approved" }]);
  // The continuation run journals the call's later states under its own run.
  const states = settled.currentMessages
    .flatMap((message: { parts: unknown[] }) => message.parts)
    .filter((part: { kind: string }) => part.kind === "tool");
  expect(states.map((part: { state: string }) => part.state)).toEqual([
    "approval-required",
    "succeeded",
  ]);
  expect(states.at(-1)).toMatchObject({
    toolCallId: "call-1",
    toolId: "orders.refund",
    state: "succeeded",
    input: { id: "o1" },
    output: { refunded: true },
  });
  expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toContain('\\"refunded\\":true');
});

test("a stop control ends a run while its model turn streams", async () => {
  const root = await agentRpcRoot("relkit-agent-ai-sdk-");
  const threadId = "conversation:stop";
  const model = scriptedSdkModel([{ hold: true }]);
  const { client } = sdkApp(root, model, "generation-a");
  const accepted = await client["relkit.agent.run"]({
    agentId,
    threadId,
    operationId: createOperationId(),
    kind: "run",
    payload: "Wait",
  });
  await waitFor(
    client,
    threadId,
    () => model.doStreamCalls.length + model.doGenerateCalls.length === 1,
  );
  const stopped = await client["relkit.agent.control"]({
    agentId,
    threadId,
    operationId: createOperationId(),
    kind: "stop",
    payload: { mode: "graceful" },
  });
  expect(stopped.status).toBe("accepted");
  const settled = await waitFor(client, threadId, idle);
  expect(settled.currentRuns).toMatchObject([{ runId: accepted.runId, status: "cancelled" }]);
  expect(settled.controls).toMatchObject([{ status: "applied", effect: "confirmed" }]);
});
