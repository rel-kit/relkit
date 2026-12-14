/**
 * Connects the shared loop of an AI SDK agent to the generated server: the thread history the
 * server loaded from the application's `agent-state` profile, the run's content sink, which journals
 * text, tools and output as the run produces them, and the run's approval handler, which waits for a
 * client's decision inside the tool call.
 */
import { approveApproval, denyApproval } from "relkit/agents/adapter";
import type { ApprovalRecord, PendingApproval } from "relkit/agents/adapter";
import type { AgentContentSink, AgentConversationMessage } from "relkit/agents";
import type { AgentAdapterFrame, AgentThreadState, AgentToolBridge } from "relkit/agent-adapters";
import type { AiSdkInvocationOptions } from "./runtime-invoke.types.js";

type ToolState = Parameters<NonNullable<AgentContentSink["emitTool"]>>[0]["state"];

/**
 * Builds the stored thread a run continues from the conversation the server loaded for it; the
 * shared loop puts the agent's instructions first.
 * @param threadId - Thread the run belongs to.
 * @param history - Earlier user and assistant messages of the thread, oldest first.
 * @returns The thread state, or `undefined` for a thread without history.
 */
export function threadFromHistory(
  threadId: string,
  history: readonly AgentConversationMessage[] | undefined,
): AgentThreadState | undefined {
  if (history === undefined || history.length === 0) return undefined;
  return {
    threadId,
    messages: history.map((message) => ({ role: message.role, content: message.content })),
  };
}

/**
 * Writes the loop's frames to the run's content sink: text as it streams, and each tool call's
 * input and outcome.
 * @param sink - The run's content sink; without one, frames are not written.
 * @param signal - The run's cancellation signal.
 * @returns A writer to call with every frame, in order.
 */
export function contentWriter(sink: AgentContentSink | undefined, signal: AbortSignal) {
  const texts = new Map<string, { readonly createdAt: string; text: string }>();
  return async (frame: AgentAdapterFrame): Promise<void> => {
    if (sink === undefined) return;
    if (frame.kind === "text") {
      const message = texts.get(frame.messageId) ?? {
        createdAt: new Date().toISOString(),
        text: "",
      };
      message.text += frame.delta;
      const complete = frame.phase === undefined || frame.phase === "end";
      if (complete) texts.delete(frame.messageId);
      else texts.set(frame.messageId, message);
      await sink.emitMessage?.(
        {
          messageId: frame.messageId,
          role: "assistant",
          parts: [
            {
              partId: `${frame.messageId}:text:0`,
              kind: "text",
              text: message.text,
              state: complete ? "complete" : "streaming",
            },
          ],
          createdAt: message.createdAt,
        },
        signal,
      );
    } else if (frame.kind === "tool-call") {
      await emitTool(sink, frame.call.toolCallId, frame.toolId, "input-ready", signal, {
        value: frame.call.input ?? {},
      });
    } else if (frame.kind === "tool-result" && frame.outcome.status !== "approval-required") {
      const { outcome } = frame;
      await emitTool(
        sink,
        outcome.toolCallId,
        frame.toolId,
        outcome.status,
        signal,
        outcome.status === "succeeded" ? { value: outcome.output ?? null } : {},
      );
    }
  };
}

/**
 * Wraps the tool bridge so a tool that needs approval waits for the run's approval handler inside
 * the call, as the LangChain adapter's RelKit tools do; the run does not end while it waits.
 * @param bridge - The agent's tool bridge.
 * @param options - The invocation with its approval handler and content sink.
 * @param signal - The run's cancellation signal; it ends a wait.
 * @returns A bridge whose calls never return `approval-required`.
 */
export function approvingTools(
  bridge: AgentToolBridge,
  options: AiSdkInvocationOptions & {
    readonly approval: NonNullable<AiSdkInvocationOptions["approval"]>;
  },
  signal: AbortSignal,
): AgentToolBridge {
  const tools: AgentToolBridge = {
    definitions: bridge.definitions,
    call: async (call, callOptions = {}) => {
      const outcome = await bridge.call(call, callOptions);
      if (outcome.status !== "approval-required") return outcome;
      const pending = outcome.approval;
      await emitTool(
        options.contentSink,
        call.toolCallId,
        pending.toolId,
        "approval-required",
        signal,
      );
      const decision = await untilAborted(Promise.resolve(options.approval(pending)), signal);
      const record = approvalRecord(pending, decision);
      await emitTool(
        options.contentSink,
        call.toolCallId,
        pending.toolId,
        record.state === "approved" ? "running" : "denied",
        signal,
      );
      return bridge.call(call, { ...callOptions, approval: record });
    },
  };
  return Object.freeze(tools);
}

function approvalRecord(
  pending: PendingApproval,
  decision: Awaited<ReturnType<NonNullable<AiSdkInvocationOptions["approval"]>>>,
): ApprovalRecord {
  if (decision === true || decision === "approved") return approveApproval(pending);
  if (decision === false || decision === "denied") return denyApproval(pending);
  return decision;
}

async function emitTool(
  sink: AgentContentSink | undefined,
  toolCallId: string,
  toolId: string,
  state: ToolState,
  signal: AbortSignal,
  extra: { readonly value?: unknown } = {},
): Promise<void> {
  await sink?.emitTool?.({ toolCallId, toolId, state, ...extra }, signal);
}

function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      },
      (cause: unknown) => {
        signal.removeEventListener("abort", abort);
        reject(cause);
      },
    );
  });
}
