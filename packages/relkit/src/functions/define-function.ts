import { createUnboundIdentity } from "../invocation/index.js";
import { Effect } from "effect";
import type { DefineFunction, DefineFunctionEffect } from "./define-function.types.js";
import { createFunctionDescriptorEffect } from "./function-descriptor-factory.js";
import {
  FunctionOperationError,
  observeFunction,
  runFunctionSync,
} from "./function-observability.js";
import type { FunctionImplementationOptions } from "./define-function.types.js";
import type { FunctionDependencies, FunctionDescriptor } from "./types.js";

export type {
  AgentClientFor,
  AgentClients,
  AgentRef,
  AgentRefAny,
  AuthContext,
  BucketClient,
  BucketClientFor,
  BucketClients,
  BucketObjectMetadata,
  BucketRef,
  BucketRefAny,
  CacheClient,
  CacheClientFor,
  CacheClients,
  CacheOperationOptions,
  CacheRef,
  CacheRefAny,
  ChannelRef,
  ChannelRefAny,
  DatabaseClientFor,
  DatabaseClients,
  DatabaseRef,
  DatabaseRefAny,
  DescriptorRef,
  DefineFunctionOptions,
  EventClientFor,
  EventClients,
  EventAttributeValue,
  EventPublishOptions,
  EventPublishResult,
  EventRef,
  EventRefAny,
  ExportPropsContext,
  FunctionClientFor,
  FunctionClients,
  FunctionContext,
  FunctionDependencies,
  FunctionDescriptor,
  FunctionRef,
  FunctionRefAny,
  HookClientFor,
  InvocationMetadata,
  InvocationSource,
  JobClientFor,
  JobClients,
  JobRef,
  JobRefAny,
  TaskClientFor,
  TaskClients,
  TaskTriggerOptions,
  PublicClock,
  PublicLogger,
  ResolvedApplicationEnv,
} from "./types.js";
import { keepDefinition, keepingDefinitions } from "../invocation/kept-definition.js";

const defineFunctionOperation = Effect.fn("functions.function.define")(
  (
    options: FunctionImplementationOptions,
  ): Effect.Effect<
    FunctionDescriptor<string, unknown, unknown, FunctionDependencies>,
    FunctionOperationError
  > =>
    observeFunction(
      "function.define",
      Effect.gen(function* () {
        const id = yield* Effect.sync(() =>
          options.id === undefined ? createUnboundIdentity() : options.id,
        );
        return (yield* createFunctionDescriptorEffect({
          ...options,
          id,
          invocationMode: "callable",
        })) as FunctionDescriptor<string, unknown, unknown, FunctionDependencies>;
      }),
    ),
);

/** Defines a callable function through Effect.
 * @param options - Function schemas, handler, and metadata.
 * @returns Descriptor or tagged validation failure.
 * @example Effect.runSync(defineFunctionEffect({ input, output, handler }));
 */
// The public signature infers schemas and context; the implementation reads plain options.
export const defineFunctionEffect = keepingDefinitions(
  defineFunctionOperation,
  () => defineFunction,
) as DefineFunctionEffect;

/**
 * Defines the graph-visible executable unit shared by HTTP, background, tool, and agent calls.
 *
 * The `id` is optional for source-scoped functions; the compiler derives it from the
 * source/export hierarchy. Durable resources keep explicit IDs. The handler receives
 * validated reusable input and an invocation-scoped context. Declare every function it calls
 * under `dependencies.functions` and call it through `context.functions`, so the common engine
 * preserves validation, service policy, limits, and telemetry.
 *
 * @param options - Function schemas, handler, and metadata.
 * @returns Frozen callable descriptor.
 * @throws TypeError for invalid definition inputs.
 * @example
 * ```ts
 * import { defineFunction } from "relkit/functions"
 * import { s } from "relkit/schema"
 *
 * const greet = defineFunction({
 *   input: s.object({ name: s.string() }),
 *   output: s.object({ message: s.string() }),
 *   handler: async ({ name }, context) => {
 *     context.log.info("greeting requested")
 *     return { message: `Hello, ${name}!` }
 *   }
 * })
 * const welcome = defineFunction({
 *   input: s.object({ name: s.string() }),
 *   output: s.object({ message: s.string() }),
 *   dependencies: { functions: { greet } },
 *   handler: ({ name }, context) => context.functions.greet({ name })
 * })
 * void welcome
 * ```
 * @category Functions
 * @since 0.1.0
 */
export const defineFunction = ((options: FunctionImplementationOptions) =>
  keepDefinition(
    runFunctionSync(defineFunctionOperation(options)),
    defineFunction as never,
    options,
  )) as DefineFunction;
