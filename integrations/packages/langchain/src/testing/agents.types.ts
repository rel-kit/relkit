/** Publishes the native agent test harness helpers from the explicit integration while sharing RelKit testing ownership and clock boundaries. This companion preserves the native input and output types without starting runtime work. */

import type {
  AgentCapturePolicy,
  AgentObservedEdge,
  AgentRuntimeHooks,
  PendingApproval,
} from "relkit/agents";
import type {
  AgentApprovalHandler,
  AgentDescriptor,
  AgentInvocationOptions,
  AgentRuntimeOptions,
} from "../index.js";
import type { spanSnapshot } from "relkit/invocation";
import type { JsonValue } from "relkit/contracts";
import type { InferInput, InferOutput } from "relkit/schema";
import type { TestFailureControls } from "@relkit/testing/fakes";

/** Native agent descriptor vocabulary retained by public test inference. @experimental */
export type TestAgentDescriptor = AgentDescriptor<string, unknown, unknown>;

/** Fixed or pending native approval policy vocabulary. @experimental */
export type TestAgentApprovalMode = "approved" | "denied" | "pending";

/** Fixed, pending or caller-native approval decision authority. @experimental */
export type TestAgentApproval = TestAgentApprovalMode | AgentApprovalHandler;

/** Scripted native model outcome supporting final values, tool calls and failures. @experimental */
export type TestModelTurn =
  | {
      readonly type: "tool-call";
      readonly callId: string;
      readonly toolId: string;
      readonly input: JsonValue;
    }
  | { readonly type: "final"; readonly output: JsonValue }
  | { readonly type: "error"; readonly code: string; readonly message: string }
  | { readonly type: "cancelled"; readonly reason?: string };

/** Network-free model identity, hanging behavior and explicit logging policy. @experimental */
export interface TestAgentModelOptions {
  readonly logger?: NonNullable<
    Parameters<typeof import("@relkit/testing/testing-owner").testingLoggerLayer>[0]
  >;
  readonly provider?: string;
  readonly modelId?: string;
  readonly hang?: boolean;
}

/** Detached native request and scripted turn evidence captured in order. @experimental */
export interface TestAgentModelCall {
  readonly index: number;
  readonly request: {
    readonly messages: readonly unknown[];
    readonly tools: readonly unknown[];
  };
  readonly turn: TestModelTurn;
}

/** Public model facade owning script mutation, capture and release. @experimental */
export interface TestAgentModel {
  readonly provider: string;
  readonly modelId: string;
  readonly calls: readonly TestAgentModelCall[];
  readonly script: (turns: readonly TestModelTurn[]) => void;
  readonly reset: () => void;
  readonly close: () => Promise<void>;
}

/**
 * Native agent, tool engine, model script and capture dependencies.
 * @typeParam Agent - Native descriptor determining input/output schema inference.
 * @experimental
 */
export interface TestAgentOptions<Agent extends TestAgentDescriptor = TestAgentDescriptor> {
  readonly logger?: NonNullable<
    Parameters<typeof import("@relkit/testing/testing-owner").testingLoggerLayer>[0]
  >;
  readonly agent: Agent;
  readonly tools: AgentRuntimeOptions["tools"];
  readonly engine: AgentRuntimeOptions["engine"];
  readonly script?: readonly TestModelTurn[];
  readonly model?: TestAgentModelOptions;
  readonly maxInputBytes?: number;
  readonly maxOutputBytes?: number;
  readonly approval?: TestAgentApproval;
  readonly failures?: TestFailureControls;
  readonly hooks?: AgentRuntimeHooks;
  readonly capture?: AgentCapturePolicy;
}

/** Invocation-only native overrides excluding owned model and engine dependencies. @experimental */
export type TestAgentInvocationOptions = Omit<
  AgentInvocationOptions,
  "input" | "approval" | "hooks"
>;

/** Detached observed span and edge evidence for a test invocation. @experimental */
export interface TestAgentTraceSnapshot {
  readonly spans: readonly ReturnType<typeof spanSnapshot>[];
  readonly edges: readonly AgentObservedEdge[];
}

/** Owned trace evidence with explicit read, clear and assertion operations. @experimental */
export interface TestAgentTrace extends TestAgentTraceSnapshot {
  readonly read: () => TestAgentTraceSnapshot;
  readonly clear: () => void;
  readonly assert: (expected: TestAgentTraceExpectation) => void;
}

/** Selected span, outcome and tool-edge evidence checked by trace assertions. @experimental */
export interface TestAgentTraceExpectation {
  readonly spanKinds?: readonly ReturnType<typeof spanSnapshot>["kind"][];
  readonly names?: readonly string[];
  readonly edges?: readonly AgentObservedEdge[];
}

/** Synchronous selection controls over owned pending native decisions. @experimental */
export interface TestAgentApprovals {
  readonly pending: () => readonly PendingApproval[];
  readonly approve: (toolCallId?: string) => void;
  readonly deny: (toolCallId?: string) => void;
}

/**
 * Owned native agent facade preserving schema inference, approvals and trace evidence.
 * @typeParam Agent - Native descriptor determining input/output schema inference.
 * @experimental
 */
export interface TestAgent<Agent extends TestAgentDescriptor = TestAgentDescriptor> {
  readonly model: TestAgentModel;
  readonly failures: TestFailureControls;
  readonly approvals: TestAgentApprovals;
  readonly pending: () => readonly PendingApproval[];
  readonly trace: TestAgentTrace;
  readonly script: (turns: readonly TestModelTurn[]) => void;
  readonly invoke: (
    input: InferInput<Agent["input"]>,
    options?: TestAgentInvocationOptions,
  ) => Promise<InferOutput<Agent["output"]>>;
  readonly reset: () => void;
  readonly close: () => Promise<void>;
}
