/**
 * One mapping from adapter frames to AG-UI events: what the conformance suite asserts through
 * `agUiEvents` is what the generated server sends for the journal frames of the same frame.
 */
import { describe, expect, test } from "vitest";
import { agUiEvents, type AgentAdapterFrame } from "../../src/agent-adapters/index.js";
import { adapterProtocolFrames } from "../../src/agent-adapters/adapter-events.js";
import { agUiFrames } from "../../src/runtime-hono/agent-protocol-encoding.js";
import type { AgentProtocolFrame } from "../../src/runtime-hono/agent-protocol-stream.js";

const approval = {
  invocationId: "inv-1",
  toolCallId: "call-2",
  toolId: "cancel-order",
  sideEffect: "write",
  policy: "always",
  required: true,
  state: "pending",
} as const;

/** Each adapter frame with the journal frames the server stream carries for it. */
const cases: readonly (readonly [string, AgentAdapterFrame, readonly AgentProtocolFrame[]])[] = [
  [
    "run-started",
    { kind: "run-started", threadId: "t1", runId: "r1" },
    [{ kind: "run-started", threadId: "t1", runId: "r1" }],
  ],
  [
    "text",
    { kind: "text", messageId: "m1", delta: "Hello" },
    [
      { kind: "text-start", messageId: "m1" },
      { kind: "text-delta", messageId: "m1", delta: "Hello" },
      { kind: "text-end", messageId: "m1" },
    ],
  ],
  [
    "tool-call",
    {
      kind: "tool-call",
      toolId: "lookup-order",
      call: { toolCallId: "call-1", name: "lookup_order", input: { orderId: "o1" } },
    },
    [
      {
        kind: "tool",
        toolCallId: "call-1",
        toolId: "lookup-order",
        state: "input-ready",
        inputStarted: true,
        inputDelta: '{"orderId":"o1"}',
      },
    ],
  ],
  [
    "tool-result succeeded",
    {
      kind: "tool-result",
      toolId: "lookup-order",
      outcome: { status: "succeeded", toolCallId: "call-1", output: { status: "open" } },
    },
    [
      {
        kind: "tool",
        toolCallId: "call-1",
        toolId: "lookup-order",
        state: "succeeded",
        value: { status: "open" },
      },
    ],
  ],
  [
    "tool-result failed",
    {
      kind: "tool-result",
      toolId: "lookup-order",
      outcome: { status: "failed", toolCallId: "call-1", code: "E", message: "No order." },
    },
    [
      {
        kind: "tool",
        toolCallId: "call-1",
        toolId: "lookup-order",
        state: "failed",
        value: { status: "failed", toolCallId: "call-1", code: "E", message: "No order." },
      },
    ],
  ],
  [
    "approval",
    { kind: "approval", approvals: [approval] },
    [{ kind: "approval", approvalId: "inv-1:call-2", value: approval }],
  ],
  [
    "run-finished completed",
    {
      kind: "run-finished",
      threadId: "t1",
      runId: "r1",
      result: { status: "completed", threadId: "t1", output: "Done." },
    },
    [{ kind: "terminal", threadId: "t1", runId: "r1", status: "succeeded", output: "Done." }],
  ],
  [
    "run-finished stopped",
    {
      kind: "run-finished",
      threadId: "t1",
      runId: "r1",
      result: { status: "stopped", threadId: "t1", runId: "r1" },
    },
    [{ kind: "terminal", threadId: "t1", runId: "r1", status: "cancelled" }],
  ],
  [
    "run-error",
    { kind: "run-error", code: "RELKIT_AGENT_FAILED", message: "Model failed." },
    [
      {
        kind: "terminal",
        threadId: "",
        runId: "",
        status: "failed",
        code: "RELKIT_AGENT_FAILED",
        message: "Model failed.",
      },
    ],
  ],
];

describe("adapter frames and the server stream use one AG-UI mapping", () => {
  test.each(cases)("%s", (_name, frame, journal) => {
    expect([...adapterProtocolFrames(frame)]).toEqual(journal);
    const server = journal.flatMap((entry) => [...agUiFrames(entry)]);
    expect([...agUiEvents(frame)]).toEqual(server);
  });
});
