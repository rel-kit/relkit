/**
 * The shared AG-UI encoder writes event types as strings so that `relkit/agent-adapters` does not
 * load the optional `@ag-ui/core`; each one must be a value of `@ag-ui/core`'s `EventType`.
 */
import { EventType } from "@ag-ui/core";
import { expect, test } from "vitest";
import { agUiFrames } from "../../src/agent-adapters/protocol-events.js";
import type { AgentProtocolFrame } from "../../src/agent-adapters/protocol-frame.types.js";

const frames: readonly AgentProtocolFrame[] = [
  { kind: "run-started", threadId: "t", runId: "r" },
  { kind: "state", value: {} },
  { kind: "text-start", messageId: "m" },
  { kind: "text-delta", messageId: "m", delta: "a" },
  { kind: "text-end", messageId: "m" },
  {
    kind: "tool",
    toolCallId: "c",
    toolId: "t",
    state: "input-ready",
    inputStarted: true,
    inputDelta: "{}",
  },
  { kind: "tool", toolCallId: "c", toolId: "t", state: "succeeded", value: 1 },
  { kind: "tool", toolCallId: "c", toolId: "t", state: "failed", value: 1 },
  { kind: "approval", approvalId: "a", value: {} },
  {
    kind: "event",
    event: "execution",
    value: { nativeSequence: 1, kind: "values", scope: [], occurredAt: "now", value: {} },
  },
  { kind: "terminal", threadId: "t", runId: "r", status: "succeeded" },
  { kind: "terminal", threadId: "t", runId: "r", status: "approval-interrupted" },
  { kind: "terminal", threadId: "t", runId: "r", status: "failed" },
];

test("every event type the shared encoder writes is an @ag-ui/core EventType", () => {
  const types = new Set(frames.flatMap((frame) => [...agUiFrames(frame)].map((e) => e.type)));
  expect(types.size).toBe(12);
  const known = new Set<unknown>(Object.values(EventType));
  for (const type of types) expect(known.has(type), String(type)).toBe(true);
});
