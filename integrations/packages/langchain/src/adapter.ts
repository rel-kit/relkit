/**
 * The LangChain agent adapter. `langchain({ ... })` is the value an agent's `runtime` field holds;
 * its options carry LangChain-native models, middleware, tools, persistence and DeepAgents
 * capabilities, and any of them ties the agent to this adapter.
 */
import { defineAgentRuntime, type AgentRuntimeAdapter } from "relkit/agent-adapters";
import type { AgentClientPolicy } from "relkit/agents/adapter";
import type { StandardSchemaV1 } from "relkit/schema";
import { prepareAgentDescriptor } from "./define-agent-build.js";
import { copyAgentMiddleware, middlewareStateKeys } from "./define-agent-native.js";
import type {
  AgentClientStateKey,
  AgentMiddleware,
  AgentModel,
  AgentTool,
} from "./define-agent-native.types.js";
import type { DeepAgentCapabilities } from "./define-agent-deep.types.js";
import type { AgentClientContractMetadata } from "./client-contract-metadata.js";
import type { DefineAgentOptions } from "./define-agent.types.js";

/** LangChain-native options accepted by `langchain({ ... })`. */
export interface LangchainAgentOptions<
  Middleware extends readonly AgentMiddleware[] = readonly AgentMiddleware[],
  Tools extends readonly AgentTool[] = readonly AgentTool[],
> extends DeepAgentCapabilities {
  /** A LangChain model or model factory; omitted resolves the agent's model profile. */
  readonly model?: AgentModel;
  readonly middleware?: Middleware;
  /** LangChain tools added after the agent's RelKit tools. */
  readonly tools?: Tools;
}

/** Descriptor fields the LangChain adapter adds to an agent. */
export type LangchainNativeFields<Middleware extends readonly AgentMiddleware[]> = {
  readonly model?: AgentModel;
  readonly tools: readonly AgentTool[];
  readonly middleware: Middleware;
  readonly client?: AgentClientPolicy<(...args: any[]) => unknown, AgentClientStateKey<Middleware>>;
  readonly clientContract: AgentClientContractMetadata;
} & DeepAgentCapabilities;

/** Value returned by `langchain({ ... })`; `Model` is the model object or factory its options
 * hold, if any, so `defineAgent` can tell that such an agent names no `connection`. */
export type LangchainRuntime<
  Middleware extends readonly AgentMiddleware[] = readonly [],
  Tools extends readonly AgentTool[] = readonly [],
  Model extends AgentModel | undefined = AgentModel | undefined,
> = AgentRuntimeAdapter<
  "langchain",
  Omit<LangchainAgentOptions<Middleware, Tools>, "model"> & { readonly model?: Model },
  LangchainNativeFields<Middleware>,
  AgentClientStateKey<Middleware>
>;

const NATIVE_KEYS = [
  "model",
  "middleware",
  "tools",
  "subagents",
  "skills",
  "memory",
  "backend",
  "checkpointer",
  "store",
  "interruptOn",
] as const;

/**
 * Selects LangChain to execute an agent.
 * @param options - LangChain-native extras; every one of them ties the agent to this adapter.
 * @returns The adapter value for `defineAgent({ runtime })`.
 * @example
 * ```ts
 * import { langchain } from "@relkit/langchain";
 * import { defineAgent } from "relkit/agents";
 * import { s } from "relkit/schema";
 *
 * const support = defineAgent({
 *   id: "support",
 *   runtime: langchain(),
 *   model: "default",
 *   input: s.object({ message: s.string() }),
 *   output: s.object({ answer: s.string() }),
 *   instructions: "Reply briefly.",
 *   tools: [],
 *   limits: { maxSteps: 4, maxToolCalls: 2, timeoutMs: 30_000 },
 * });
 * void support;
 * ```
 * @category Agents
 * @since 0.9.0
 */
export function langchain<
  const Middleware extends readonly AgentMiddleware[] = readonly [],
  const Tools extends readonly AgentTool[] = readonly [],
  const Model extends AgentModel | undefined = undefined,
>(
  options: LangchainAgentOptions<Middleware, Tools> & { readonly model?: Model } = {},
): LangchainRuntime<Middleware, Tools, Model> {
  if (options === null || typeof options !== "object") {
    throw new TypeError("langchain() options must be an object");
  }
  const middleware = copyAgentMiddleware(options.middleware ?? ([] as unknown as Middleware));
  const native = NATIVE_KEYS.filter((key) => options[key] !== undefined);
  return defineAgentRuntime<
    "langchain",
    Omit<LangchainAgentOptions<Middleware, Tools>, "model"> & { readonly model?: Model },
    LangchainNativeFields<Middleware>,
    AgentClientStateKey<Middleware>
  >({
    adapterId: "langchain",
    integrationId: "langchain",
    options,
    nativeOptions: native,
    clientStateKeys: [...middlewareStateKeys(middleware)],
    extend: ({ id, options: authored, descriptor: generic }) => {
      const portable = authored as unknown as DefineAgentOptions<
        string,
        StandardSchemaV1,
        StandardSchemaV1,
        Middleware,
        readonly AgentTool[]
      >;
      // The selector RelKit built from `connection` and `model`; an adapter model wins over it.
      const model = options.model ?? (generic as { readonly model?: string }).model;
      const descriptor = prepareAgentDescriptor({
        ...portable,
        ...(model === undefined ? {} : { model }),
        // The authored tools, whose descriptors give the client contract its schemas; a tool listed
        // by name takes the named entry RelKit's copy made for it.
        tools: [
          ...(portable.tools ?? []).map((tool, index) =>
            typeof tool === "string" ? (generic.tools as readonly AgentTool[])[index]! : tool,
          ),
          ...(options.tools ?? []),
        ],
        middleware,
        ...deepOptions(options),
      })(id);
      const {
        kind: _kind,
        id: _id,
        ref: _ref,
        ...fields
      } = descriptor as unknown as Record<string, unknown>;
      return fields;
    },
  });
}

function deepOptions(options: DeepAgentCapabilities): DeepAgentCapabilities {
  const keys = ["subagents", "skills", "memory", "backend", "checkpointer", "store", "interruptOn"];
  return Object.fromEntries(
    keys.flatMap((key) => {
      const value = options[key as keyof DeepAgentCapabilities];
      return value === undefined ? [] : [[key, value]];
    }),
  ) as DeepAgentCapabilities;
}
