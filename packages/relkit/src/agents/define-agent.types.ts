/**
 * Defines the portable agent contract. The `runtime` adapter executes the agent; adapter-specific
 * options such as LangChain middleware live in that adapter's options.
 */
import type {
  ConnectionName,
  DescriptorBase,
  DescriptorMetadata,
  RemovedOption,
} from "../contracts/index.js";
import type { AgentRef } from "../functions/index.js";
import type { StandardSchemaV1 } from "../schema/index.js";
import type { ToolRefAny } from "../tools/index.js";
import type { AgentChatMapping, AgentClientPolicy, AgentControl } from "./agent-client.js";
import type { AgentClientContractMetadata } from "./client-contract-metadata.types.js";
import type {
  AgentRuntimeAdapterAny,
  AgentRuntimeNativeFields,
  AgentRuntimeReference,
  AgentRuntimeStateKey,
} from "../agent-adapters/index.js";

export interface PromptTemplate {
  readonly template: string;
  readonly variables?: readonly string[];
}

export interface PromptInstructions {
  readonly kind: "prompt";
  readonly id: string;
  readonly ref: { readonly kind: "prompt"; readonly id: string };
  readonly value: string | readonly string[];
}

export type AgentInstructions = string | PromptTemplate | PromptInstructions;

/** Limits retained by the selected execution integration. */
export interface AgentLimits {
  readonly maxSteps: number;
  readonly maxToolCalls: number;
  readonly timeoutMs: number;
}

/** A tool an agent lists: its name, such as `"orders.lookupOrder"`, or the imported tool. */
export type AgentToolEntry = ToolRefAny | import("../functions/reference-names.types.js").ToolName;

/** Handler-free tool identities retaining each authored literal reference. */
export type AgentToolReferences<Tools extends readonly AgentToolEntry[]> = {
  readonly [Index in keyof Tools]: Tools[Index] extends ToolRefAny
    ? Pick<Tools[Index], "ref">
    : { readonly ref: { readonly kind: "tool"; readonly id: string } };
};

/** Plain agent metadata; no execution SDK is evaluated by this declaration. */
export interface AgentDescriptor<
  Id extends string,
  Input,
  Output,
  InputSchema extends StandardSchemaV1 = StandardSchemaV1,
  OutputSchema extends StandardSchemaV1 = StandardSchemaV1,
  Tools extends readonly AgentToolEntry[] = readonly ToolRefAny[],
  AdapterId extends string = string,
>
  extends DescriptorBase<"agent", Id>, AgentRef<Id, InputSchema, OutputSchema> {
  /** Model profile bound in `relkit.config.ts`, optionally with a model override (`default:gpt-5`). */
  readonly model?: string;
  /** The adapter that executes the agent. */
  readonly runtime: AgentRuntimeReference<AdapterId>;
  readonly instructions: AgentInstructions;
  readonly tools: AgentToolReferences<Tools>;
  readonly middleware: readonly [];
  readonly limits: AgentLimits;
  readonly stateProfile?: string;
  readonly client?: AgentClientPolicy<NonNullable<AgentClientPolicy["authorize"]>, never>;
  readonly chat?: AgentChatMapping;
  readonly controls?: readonly AgentControl[];
  readonly clientContract: AgentClientContractMetadata;
}

/** Whether an adapter value holds its own model object or factory, such as
 * `langchain({ model })`; such an agent names no `connection`. */
export type AgentRuntimeHasModel<Runtime> = Runtime extends {
  readonly options: { readonly model?: infer Model };
}
  ? [Exclude<Model, undefined>] extends [never]
    ? false
    : true
  : false;

/** The earlier model selector: a `providers.ai` entry, optionally with a model (`smart:gpt-5`). */
export type AgentModelSelector = ConnectionName<"model"> | `${ConnectionName<"model">}:${string}`;

/** How an agent picks its model (design D24): `connection` names its `providers.ai` entry and
 * `model` beside it replaces the model name that entry binds; a string `model` alone is the earlier
 * selector. An agent whose adapter holds a model object names no `connection`. */
export type AgentModelChoice<Runtime> =
  AgentRuntimeHasModel<Runtime> extends true
    ? { readonly connection?: never; readonly model?: AgentModelSelector }
    : | {
          /** The `providers.ai` entry that runs the agent, a bare entry name. */
          readonly connection: ConnectionName<"model">;
          /** A model name that replaces the one the entry binds, on the entry's provider,
           * such as `"gpt-5-mini"`. */
          readonly model?: string;
        }
      | {
          readonly connection?: undefined;
          /** @deprecated Name the entry with `connection`; `model` beside it is a model name.
           * The entry of `providers` that runs the agent, optionally with a model override
           * (`gpt:gpt-5`): the entry `default`, or the only model, when omitted. */
          readonly model?: AgentModelSelector;
        };

/** Portable agent inputs plus the `runtime` adapter that executes the agent; the model is
 * chosen by {@link AgentModelChoice}. */
export type DefineAgentOptions<
  Id extends string,
  InputSchema extends StandardSchemaV1,
  OutputSchema extends StandardSchemaV1,
  Tools extends readonly AgentToolEntry[],
  Runtime extends AgentRuntimeAdapterAny = AgentRuntimeAdapterAny,
> = DefineAgentBaseOptions<Id, InputSchema, OutputSchema, Tools, Runtime> &
  AgentModelChoice<Runtime>;

/** The options of `defineAgent` other than its model. */
export interface DefineAgentBaseOptions<
  Id extends string,
  InputSchema extends StandardSchemaV1,
  OutputSchema extends StandardSchemaV1,
  Tools extends readonly AgentToolEntry[],
  Runtime extends AgentRuntimeAdapterAny = AgentRuntimeAdapterAny,
> extends DescriptorMetadata {
  readonly id?: Id;
  readonly input: InputSchema;
  readonly output: OutputSchema;
  /** Adapter that executes the agent, such as `langchain()` from `@relkit/langchain`. */
  readonly runtime: Runtime;
  readonly instructions: AgentInstructions;
  /** The agent's tools: their names, such as `"orders.lookupOrder"`, or the imported tools. */
  readonly tools: Tools;
  readonly limits: AgentLimits;
  /** The `cache` entry that keeps the agent's threads and runs: the entry `default`, or the
   * only one, when omitted. A client-exposed agent always keeps them. */
  readonly state?: ConnectionName<"agent-state">;
  /** Removed: name the entry with `state`. */
  readonly stateProfile?: RemovedOption<"stateProfile", "state">;
  readonly client?: AgentClientPolicy<
    NonNullable<AgentClientPolicy["authorize"]>,
    AgentRuntimeStateKey<Runtime>
  >;
  readonly chat?: AgentChatMapping;
  readonly controls?: readonly AgentControl[];
}

/**
 * Descriptor `defineAgent` returns: the portable descriptor with the adapter's native fields.
 */
export type AgentDefinition<
  Id extends string,
  InputSchema extends StandardSchemaV1,
  OutputSchema extends StandardSchemaV1,
  Tools extends readonly AgentToolEntry[],
  Runtime extends AgentRuntimeAdapterAny,
> = Omit<
  AgentDescriptor<
    Id,
    import("../schema/index.js").InferInput<InputSchema>,
    import("../schema/index.js").InferOutput<OutputSchema>,
    InputSchema,
    OutputSchema,
    Tools,
    Runtime["adapterId"]
  >,
  keyof AgentRuntimeNativeFields<Runtime>
> &
  AgentRuntimeNativeFields<Runtime>;
