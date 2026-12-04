/** Exposes SDK-native agent authoring with inferred input and output types; validation and descriptor assembly are delegated to the integration's owning helpers. This companion preserves the native input and output types without starting runtime work. */

import type {
  ConnectionName,
  DescriptorBase,
  DescriptorMetadata,
  RemovedOption,
} from "relkit/contracts";
import type { AgentRef } from "relkit/functions";
import type { StandardSchemaV1 } from "relkit/schema";
import type { AgentChatMapping, AgentClientPolicy, AgentControl } from "relkit/agents/agent-client";
import type { AgentClientContractMetadata } from "./client-contract-metadata.js";
import type {
  AgentClientStateKey,
  AgentMiddleware,
  AgentModel,
  AgentTool,
} from "./define-agent-native.js";
import type { DeepAgentCapabilities } from "./define-agent-deep.js";

/** Instructions written as a template with named variables. */
export interface PromptTemplate {
  readonly template: string;
  readonly variables?: readonly string[];
}

/** Instructions taken from a declared prompt. */
export interface PromptInstructions {
  readonly kind: "prompt";
  readonly id: string;
  readonly ref: { readonly kind: "prompt"; readonly id: string };
  readonly value: string | readonly string[];
}

/** Instructions an agent accepts: text, a template or a declared prompt. */
export type AgentInstructions = string | PromptTemplate | PromptInstructions;

/** Finite step, tool-call and time limits of one agent run. */
export interface AgentLimits {
  readonly maxSteps: number;
  readonly maxToolCalls: number;
  readonly timeoutMs: number;
}

/** Inspectable descriptor returned by `defineAgent`. */
export interface AgentDescriptor<
  Id extends string,
  Input,
  Output,
  InputSchema extends StandardSchemaV1 = StandardSchemaV1,
  OutputSchema extends StandardSchemaV1 = StandardSchemaV1,
  Middleware extends readonly AgentMiddleware[] = readonly AgentMiddleware[],
  Tools extends readonly AgentTool[] = readonly AgentTool[],
>
  extends
    DescriptorBase<"agent", Id>,
    AgentRef<Id, InputSchema, OutputSchema>,
    DeepAgentCapabilities {
  readonly model?: AgentModel;
  /** Adapter that executes the agent; set by `defineAgent` from `relkit`. */
  readonly runtime?: import("relkit/agent-adapters").AgentRuntimeReference;
  readonly instructions: AgentInstructions;
  readonly tools: Tools;
  readonly middleware: Middleware;
  readonly limits: AgentLimits;
  readonly stateProfile?: string;
  readonly client?: AgentClientPolicy<(...args: any[]) => unknown, AgentClientStateKey<Middleware>>;
  readonly chat?: AgentChatMapping;
  readonly controls?: readonly AgentControl[];
  readonly clientContract: AgentClientContractMetadata;
}

/** Options accepted by `defineAgent`. */
export interface DefineAgentOptions<
  Id extends string,
  InputSchema extends StandardSchemaV1,
  OutputSchema extends StandardSchemaV1,
  Middleware extends readonly AgentMiddleware[],
  Tools extends readonly AgentTool[],
>
  extends DescriptorMetadata, DeepAgentCapabilities {
  readonly id?: Id;
  readonly input: InputSchema;
  readonly output: OutputSchema;
  readonly model?: AgentModel;
  readonly instructions: AgentInstructions;
  readonly tools: Tools;
  readonly middleware?: Middleware;
  readonly limits: AgentLimits;
  /** The `cache` entry that keeps the agent's threads and runs: the entry `default`, or the
   * only one, when omitted. A client-exposed agent always keeps them. */
  readonly state?: ConnectionName<"agent-state">;
  /** Removed: name the entry with `state`. */
  readonly stateProfile?: RemovedOption<"stateProfile", "state">;
  readonly client?: AgentClientPolicy<(...args: any[]) => unknown, AgentClientStateKey<Middleware>>;
  readonly chat?: AgentChatMapping;
  readonly controls?: readonly AgentControl[];
}
