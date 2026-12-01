/**
 * Encodes journal frames as AG-UI events: the one mapping the generated server and `agUiEvents` share.
 * Event types are the string values of `@ag-ui/core`'s `EventType`; this module does not import it,
 * because every agent loads `relkit/agent-adapters` and `@ag-ui/core` is an optional peer that only
 * the AG-UI transport needs. `agent-protocol-event-types.test.ts` keeps the two in step.
 */
import type { AgentExecutionEvent } from "../agents/index.js";
import { AGENT_STREAM_VERSION } from "../contracts/index.js";
import type { AgentProtocolFrame } from "./protocol-frame.types.js";

type ToolFrame = Extract<AgentProtocolFrame, { kind: "tool" }>;

/** Translate one journal frame into AG-UI protocol events. The generated server encodes its stream
 * with it, and `agUiEvents` encodes an adapter's frames with it, so both send the same events.
 * @param frame - Journal frame to encode.
 * @returns Ordered AG-UI events for state, text, tools and terminal outcomes.
 */
export function* agUiFrames(
  frame: AgentProtocolFrame,
): Iterable<Readonly<Record<string, unknown>>> {
  if (frame.kind === "run-started") {
    yield { type: "RUN_STARTED", threadId: frame.threadId, runId: frame.runId };
  } else if (frame.kind === "state") {
    yield { type: "STATE_SNAPSHOT", snapshot: frame.value };
  } else if (frame.kind === "text-start") {
    yield { type: "TEXT_MESSAGE_START", messageId: frame.messageId, role: "assistant" };
  } else if (frame.kind === "text-delta") {
    yield { type: "TEXT_MESSAGE_CONTENT", messageId: frame.messageId, delta: frame.delta };
  } else if (frame.kind === "text-end") {
    yield { type: "TEXT_MESSAGE_END", messageId: frame.messageId };
  } else if (frame.kind === "tool") {
    yield* agUiToolFrames(frame);
  } else if (frame.kind === "progress" || frame.kind === "approval") {
    yield {
      type: "CUSTOM",
      name: `relkit.${frame.kind}`,
      value: frame.kind === "progress" ? frame : frame.value,
    };
  } else if (frame.kind === "event" && frame.event === "execution") {
    yield executionEvent(frame);
  } else if (frame.kind === "event") {
    yield { type: "CUSTOM", name: `relkit.${frame.event}`, value: frame.value };
  } else if (frame.status === "succeeded") {
    yield {
      type: "RUN_FINISHED",
      threadId: frame.threadId,
      runId: frame.runId,
      result: "output" in frame ? frame.output : frame.text,
      outcome: { type: "success" },
    };
  } else if (frame.status === "approval-interrupted") {
    yield {
      type: "RUN_FINISHED",
      threadId: frame.threadId,
      runId: frame.runId,
      outcome: { type: "interrupt", approvals: frame.approvals ?? [] },
    };
  } else {
    yield {
      type: "RUN_ERROR",
      message: frame.message ?? "Agent execution failed.",
      code: frame.code ?? frame.status,
    };
  }
}

/** Translate tool input and result phases into AG-UI tool events.
 * @param frame - Native frame to validate or encode.
 * @returns Tool start, argument, end, result or custom events.
 */
function* agUiToolFrames(frame: ToolFrame): Iterable<Readonly<Record<string, unknown>>> {
  if (["started", "input-streaming", "input-ready"].includes(frame.state)) {
    if (frame.inputStarted)
      yield {
        type: "TOOL_CALL_START",
        toolCallId: frame.toolCallId,
        toolCallName: frame.toolId,
      };
    if (frame.inputDelta !== undefined)
      yield {
        type: "TOOL_CALL_ARGS",
        toolCallId: frame.toolCallId,
        delta: frame.inputDelta,
      };
    if (frame.state === "input-ready")
      yield { type: "TOOL_CALL_END", toolCallId: frame.toolCallId };
  } else if (frame.state === "succeeded") {
    yield {
      type: "TOOL_CALL_RESULT",
      messageId: `${frame.toolCallId}:result`,
      toolCallId: frame.toolCallId,
      content: JSON.stringify(frame.value),
      role: "tool",
    };
  } else {
    yield { type: "CUSTOM", name: "relkit.tool", value: frame };
  }
}

/** Encode execution events with native journal metadata for replay correlation.
 * @param frame - Native frame to validate or encode.
 * @returns An AG-UI state snapshot or custom event with RelKit metadata.
 */
function executionEvent(
  frame: Extract<AgentProtocolFrame, { readonly kind: "event" }>,
): Readonly<Record<string, unknown>> {
  const value = frame.value;
  if (!isExecutionEvent(value)) {
    return { type: "CUSTOM", name: "relkit.execution", value };
  }
  const metadata = {
    relkit: {
      protocol: "relkit.agent-event",
      version: AGENT_STREAM_VERSION,
      ...(frame.eventId === undefined ? {} : { eventId: frame.eventId }),
      ...(frame.recordId === undefined ? {} : { recordId: frame.recordId }),
      ...(frame.runId === undefined ? {} : { runId: frame.runId }),
      ...(frame.createdAt === undefined ? {} : { createdAt: frame.createdAt }),
      nativeSequence: value.nativeSequence,
      kind: value.kind,
      scope: value.scope,
      occurredAt: value.occurredAt,
      ...(value.agent === undefined ? {} : { agent: value.agent }),
      ...(value.parent === undefined ? {} : { parent: value.parent }),
      ...(value.node === undefined ? {} : { node: value.node }),
    },
  };
  if (value.kind === "values" && value.value !== undefined) {
    return { type: "STATE_SNAPSHOT", snapshot: value.value, metadata };
  }
  return {
    type: "CUSTOM",
    name: value.kind === "custom" ? customName(value.value) : "relkit.execution",
    value,
    metadata,
  };
}

/** Read a nonempty custom event name or use the RelKit fallback.
 * @param value - Value to validate or project.
 * @returns The custom name, defaulting to relkit.custom.
 */
function customName(value: unknown): string {
  return isRecord(value) && typeof value.name === "string" && value.name !== ""
    ? value.name
    : "relkit.custom";
}

/** Validate the metadata needed to encode native execution events.
 * @param value - Value to validate or project.
 * @returns Whether sequence, scope, kind and timestamp have supported shapes.
 */
function isExecutionEvent(value: unknown): value is AgentExecutionEvent {
  return (
    isRecord(value) &&
    typeof value.nativeSequence === "number" &&
    typeof value.kind === "string" &&
    Array.isArray(value.scope) &&
    value.scope.every((entry) => typeof entry === "string") &&
    typeof value.occurredAt === "string"
  );
}

/** Check whether a value is a non-null object suitable for field inspection.
 * @param value - Value to validate or project.
 * @returns Whether object fields can be inspected.
 */
function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
