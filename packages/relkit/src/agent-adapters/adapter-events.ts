/**
 * Maps neutral adapter frames to AG-UI events. An adapter frame first becomes the journal frames the
 * server stores for it, and those are encoded with the server's own encoder, so a client of the
 * generated server receives the events the conformance suite asserts.
 */
import type { AgentAdapterFrame } from "./adapter.types.js";
import { agUiFrames } from "./protocol-events.js";
import type { AgentProtocolFrame } from "./protocol-frame.types.js";

/**
 * Translates one adapter frame into the journal frames the server streams for it.
 * @param frame - Neutral frame emitted by an adapter run.
 * @returns Journal frames in stream order.
 */
export function* adapterProtocolFrames(frame: AgentAdapterFrame): Iterable<AgentProtocolFrame> {
  switch (frame.kind) {
    case "run-started":
      yield { kind: "run-started", threadId: frame.threadId, runId: frame.runId };
      return;
    case "text":
      // A whole message opens and closes in one frame; a streamed one spans its phases.
      if (frame.phase === undefined || frame.phase === "start")
        yield { kind: "text-start", messageId: frame.messageId };
      if (frame.delta !== "")
        yield { kind: "text-delta", messageId: frame.messageId, delta: frame.delta };
      if (frame.phase === undefined || frame.phase === "end")
        yield { kind: "text-end", messageId: frame.messageId };
      return;
    case "tool-call":
      yield {
        kind: "tool",
        toolCallId: frame.call.toolCallId,
        toolId: frame.toolId,
        state: "input-ready",
        inputStarted: true,
        inputDelta: JSON.stringify(frame.call.input ?? {}),
      };
      return;
    case "tool-result": {
      const outcome = frame.outcome;
      const toolCallId =
        outcome.status === "approval-required" ? outcome.approval.toolCallId : outcome.toolCallId;
      yield {
        kind: "tool",
        toolCallId,
        toolId: frame.toolId,
        state: outcome.status,
        value: outcome.status === "succeeded" ? (outcome.output ?? null) : outcome,
      };
      return;
    }
    case "approval":
      for (const approval of frame.approvals)
        yield {
          kind: "approval",
          approvalId: `${approval.invocationId}:${approval.toolCallId}`,
          value: approval,
        };
      return;
    case "run-finished": {
      const { threadId, runId, result } = frame;
      if (result.status === "completed")
        yield { kind: "terminal", threadId, runId, status: "succeeded", output: result.output };
      else if (result.status === "interrupted")
        yield {
          kind: "terminal",
          threadId,
          runId,
          status: "approval-interrupted",
          approvals: result.approvals,
        };
      else yield { kind: "terminal", threadId, runId, status: "cancelled" };
      return;
    }
    case "run-error":
      yield {
        kind: "terminal",
        threadId: "",
        runId: "",
        status: "failed",
        code: frame.code,
        message: frame.message,
      };
  }
}

/**
 * Translates one adapter frame into ordered AG-UI events, with the encoder the server uses.
 * @param frame - Neutral frame emitted by an adapter run.
 * @returns AG-UI event objects.
 * @example [...agUiEvents({ kind: "text", messageId: "m", delta: "hi" })];
 * @experimental
 */
export function* agUiEvents(frame: AgentAdapterFrame): Iterable<Readonly<Record<string, unknown>>> {
  for (const journal of adapterProtocolFrames(frame)) yield* agUiFrames(journal);
}
