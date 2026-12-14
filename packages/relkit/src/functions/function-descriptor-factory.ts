import { defineNamedErrors, hasErrorNames, isDeclaredErrorList } from "./declared-error-names.js";
import { FunctionInputError } from "./function-input-error.js";
import { createDescriptorBase, deepFreeze } from "../contracts/index.js";
import { Effect } from "effect";
import { isErrorDescriptor, type ErrorDescriptorAny } from "./define-error.js";
import { functionTry, runFunctionSync } from "./function-observability.js";
import { addCallableMethods } from "./function-descriptor-methods.js";
import {
  assertHook,
  assertSchema,
  copyDependencies,
  rejectPublishes,
  validateLimit,
} from "./define-function-validation.js";
import { isStreamOutputSchema } from "./stream.js";
import { copyAccess } from "./function-access.js";
import { copyFunctionToolMetadata } from "./function-tool.js";
import type { FunctionDescriptorFactoryOptions } from "./function-descriptor-factory.types.js";

export type { FunctionDescriptorFactoryOptions } from "./function-descriptor-factory.types.js";

/** Creates a function descriptor through Effect.
 * @param options - Definition, handler, and metadata.
 * @returns The frozen descriptor or a tagged validation failure.
 * @example Effect.runSync(createFunctionDescriptorEffect(options));
 */
export const createFunctionDescriptorEffect = Effect.fn("functions.function.create-descriptor")(
  (
    options: FunctionDescriptorFactoryOptions,
  ): Effect.Effect<unknown, import("./function-observability.js").FunctionOperationError> =>
    functionTry("function.create-descriptor", () => {
      assertSchema(options.input, "input");
      assertSchema(options.output, "output");
      if (options.progress !== undefined) assertSchema(options.progress, "progress");
      if (typeof options.handler !== "function")
        throw new FunctionInputError("Function handler must be a function");
      assertHook(options.onBefore, "onBefore");
      assertHook(options.onAfter, "onAfter");
      validateLimit(options.timeoutMs, "timeoutMs");
      validateLimit(options.concurrency, "concurrency");
      const transaction = transactionMode(options);
      const reads = readAccess(options);
      const access = copyAccess(options.access);
      if (options.invocationMode === "event-only" && options.tool !== undefined) {
        throw new FunctionInputError("Event functions cannot declare tool metadata");
      }
      if (isStreamOutputSchema(options.output) && options.tool !== undefined) {
        throw new FunctionInputError("Stream-output functions cannot declare tool metadata");
      }
      const base = createDescriptorBase("function", options.id, options);
      const dependencies = copyDependencies(options.dependencies);
      rejectPublishes((options as { readonly publishes?: unknown }).publishes);
      const errors = copyErrors(options.errors);
      const tool = options.tool === undefined ? undefined : copyFunctionToolMetadata(options.tool);
      const descriptor = {
        ...base,
        invocationMode: options.invocationMode,
        input: options.input,
        output: options.output,
        ...(options.progress === undefined ? {} : { progress: options.progress }),
        ...(options.descriptorFields ?? {}),
        ...(errors === undefined ? {} : { errors }),
        ...(dependencies === undefined ? {} : { dependencies }),
        ...(access === undefined ? {} : { access }),
        ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
        ...(options.concurrency === undefined ? {} : { concurrency: options.concurrency }),
        ...(transaction === undefined ? {} : { transaction }),
        ...reads,
        ...(tool === undefined ? {} : { tool }),
        ...(options.onBefore === undefined ? {} : { onBefore: options.onBefore }),
        ...(options.onAfter === undefined ? {} : { onAfter: options.onAfter }),
        handler: options.handler,
      };
      if (hasErrorNames(errors)) defineNamedErrors(descriptor, errors ?? []);
      if (options.invocationMode === "callable") addCallableMethods(descriptor, tool);
      return deepFreeze(descriptor);
    }),
);

/**
 * The transaction mode of a function: the authored one, else `"per-call"` for a streaming output,
 * whose writes must not hold a transaction while the stream is read.
 * @param options - The authored options.
 * @returns The mode, or undefined for the default `"invocation"`.
 * @throws FunctionInputError for another value.
 */
function transactionMode(
  options: FunctionDescriptorFactoryOptions,
): "per-call" | "invocation" | undefined {
  const mode = options.transaction;
  if (mode !== undefined && mode !== "per-call" && mode !== "invocation")
    throw new FunctionInputError('Function transaction must be "per-call" or "invocation"');
  return mode ?? (isStreamOutputSchema(options.output) ? "per-call" : undefined);
}

/**
 * The database access of a function: `databaseAccess: "read"` and its `consistency`.
 * @param options - The authored options.
 * @returns The descriptor fields; empty for the default `"write"`.
 * @throws FunctionInputError for another value, or `consistency` without `databaseAccess: "read"`.
 */
function readAccess(options: FunctionDescriptorFactoryOptions): {
  readonly databaseAccess?: "read";
  readonly consistency?: "eventual";
} {
  const { databaseAccess, consistency } = options;
  if (databaseAccess !== undefined && databaseAccess !== "read" && databaseAccess !== "write")
    throw new FunctionInputError('Function databaseAccess must be "read" or "write"');
  if (consistency !== undefined && consistency !== "causal" && consistency !== "eventual")
    throw new FunctionInputError('Function consistency must be "causal" or "eventual"');
  if (consistency !== undefined && databaseAccess !== "read")
    throw new FunctionInputError('Function consistency needs databaseAccess: "read"');
  return {
    ...(databaseAccess === "read" ? { databaseAccess } : {}),
    ...(consistency === "eventual" ? { consistency } : {}),
  };
}

/** Creates a frozen function descriptor for an authoring package.
 * @param options - Definition, handler, and metadata.
 * @returns The frozen descriptor.
 * @throws TypeError for malformed schemas, hooks, limits, or dependencies.
 * @example createFunctionDescriptor(options);
 */
export function createFunctionDescriptor(options: FunctionDescriptorFactoryOptions): unknown {
  return runFunctionSync(createFunctionDescriptorEffect(options));
}

function copyErrors(
  errors: readonly ErrorDescriptorAny[] | undefined,
): readonly ErrorDescriptorAny[] | undefined {
  if (errors === undefined) return undefined;
  // A list may hold names (design D10); `defineNamedErrors` resolves them on the descriptor.
  if (!isDeclaredErrorList(errors, isErrorDescriptor))
    throw new FunctionInputError("Function errors must be declared errors or their names");
  return Object.freeze([...errors]);
}
