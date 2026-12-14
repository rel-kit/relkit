import { defineNamedErrors, hasErrorNames } from "../functions/declared-error-names.js";
import { createDescriptorBase, deepFreeze, isDescriptor } from "../contracts/index.js";
import { createUnboundIdentity } from "../invocation/index.js";
import type { ErrorDescriptorAny } from "../functions/index.js";
import type { InferInput, StandardSchemaV1 } from "../schema/index.js";
import {
  assertSchema,
  assertCanonicalSchemaSupport,
  assertCanonicalStreamSupport,
  assertInputWireSupport,
  copyConcurrency,
  copyDependencies,
  copyErrors,
  copyObservation,
  copyResources,
  copyStreams,
  duration,
  normalizeRetry,
  normalizeVersion,
} from "./task-validation.js";
import { copyTaskTags } from "./task-policy-validation.js";
import { assertHook, copyStrings, hasOwn, isRecord, isSchema } from "./define-task-support.js";
import type {
  DefineTaskOptions,
  TaskDependencies,
  TaskDescriptor,
  TaskDescriptorAny,
  TaskExecution,
  TaskStreamSchemas,
  PublishedEventName,
} from "./task-types.js";
import { submitTask } from "./submission.js";
import { copyTaskJob } from "./task-job-options.js";
const unsupportedTaskFields = ["invoke", "target"] as const;
/**
 * Declares a typed task with an immutable execution contract and handler.
 *
 * @example
 * ```ts
 * import { defineTask } from "relkit/tasks";
 * import { s } from "relkit/schema";
 * const exportOrders = defineTask({
 *   id: "orders.export",
 *   version: "1",
 *   input: s.object({ orderIds: s.array(s.string()) }),
 *   output: s.object({ exported: s.number() }),
 *   handler: async ({ orderIds }) => ({ exported: orderIds.length }),
 * });
 * void exportOrders;
 * ```
 * @category Jobs
 * @since 0.4.1
 */
export function defineTaskValue<
  const Id extends string,
  const Version extends string,
  const InputSchema extends StandardSchemaV1,
  const OutputSchema extends StandardSchemaV1,
  const Dependencies extends TaskDependencies = {},
  const Errors extends readonly ErrorDescriptorAny[] = readonly [],
  const ProgressSchema extends StandardSchemaV1 | undefined = undefined,
  const Streams extends TaskStreamSchemas = {},
  const Execution extends TaskExecution = "durable",
>(
  options: DefineTaskOptions<
    Id,
    Version,
    InputSchema,
    OutputSchema,
    Dependencies,
    Errors,
    ProgressSchema,
    Streams,
    Execution
  >,
): TaskDescriptor<
  Id,
  Version,
  InputSchema,
  OutputSchema,
  Dependencies,
  Errors,
  ProgressSchema,
  Streams,
  Execution
> {
  if (!isRecord(options)) throw new TypeError("Task options must be an object");
  for (const field of unsupportedTaskFields) {
    if (hasOwn(options, field)) throw new TypeError(`Tasks cannot own ${field}`);
  }
  if (typeof options.handler !== "function") throw new TypeError("Task handler is required");
  assertSchema(options.input, "Task input");
  assertSchema(options.output, "Task output");
  assertCanonicalSchemaSupport(options.output, "Task output", true);
  if (options.inputWire !== undefined) assertSchema(options.inputWire, "Task inputWire");
  assertInputWireSupport(options.input, options.inputWire);
  const id = String(normalizeVersion(options.id ?? createUnboundIdentity())) as Id;
  const version = String(normalizeVersion(options.version)) as Version;
  const execution = options.execution ?? "durable";
  if (execution !== "durable" && execution !== "retryable") {
    throw new TypeError('Task execution must be "durable" or "retryable"');
  }
  const progress = options.progress;
  if (progress !== undefined) {
    assertSchema(progress, "Task progress");
    assertCanonicalSchemaSupport(progress, "Task progress");
  }
  const streams = copyStreams(options.streams);
  assertCanonicalStreamSupport(streams);
  const observation = copyObservation(options.observation, progress, streams);
  const maxDuration =
    options.maxDuration === undefined
      ? undefined
      : duration(options.maxDuration, "maxDuration", true);
  const maxElapsed =
    options.maxElapsed === undefined ? undefined : duration(options.maxElapsed, "maxElapsed", true);
  const errors = copyErrors(options.errors);
  const dependencies = copyDependencies<Dependencies>(options.dependencies);
  if ((options as { readonly publishes?: unknown }).publishes !== undefined)
    throw new TypeError(
      "`publishes` was removed; declare each event under `dependencies.events` and publish it with `ctx.events.<name>.publish(payload)`",
    );
  if ((options as { readonly logging?: unknown }).logging !== undefined)
    throw new TypeError(
      "`logging` was removed in 1.0.0; it never had an effect. Remove it from the task, and list a key in `telemetry.redaction.redactKeys` of `defineApp` to keep it out of telemetry",
    );
  const tags = copyTaskTags(options.tags);
  const job = copyTaskJob(options.job, {
    input: options.input,
    ...(options.inputWire === undefined ? {} : { inputWire: options.inputWire }),
    ...(progress === undefined ? {} : { progress }),
    ...(streams === undefined ? {} : { streams }),
  });
  const resources = copyResources(options.resources);
  const concurrency = copyConcurrency(options.concurrency, options.inputWire ?? options.input);
  assertHook(options.onStart, "onStart");
  assertHook(options.onSuccess, "onSuccess");
  assertHook(options.onFailure, "onFailure");
  const base = createDescriptorBase(
    "task",
    id,
    tags === undefined ? options : { ...options, tags },
  );
  const descriptor = {
    ...base,
    version,
    execution,
    input: options.input,
    ...(options.inputWire === undefined ? {} : { inputWire: options.inputWire }),
    output: options.output,
    ...(errors === undefined ? {} : { errors }),
    ...(dependencies === undefined ? {} : { dependencies }),
    ...(progress === undefined ? {} : { progress }),
    ...(streams === undefined ? {} : { streams }),
    ...(observation === undefined ? {} : { observation }),
    retry: normalizeRetry(options.retry),
    ...(resources === undefined ? {} : { resources }),
    ...(concurrency === undefined ? {} : { concurrency }),
    ...(maxDuration === undefined ? {} : { maxDuration }),
    ...(maxElapsed === undefined ? {} : { maxElapsed }),
    ...(options.onStart === undefined ? {} : { onStart: options.onStart }),
    ...(options.onSuccess === undefined ? {} : { onSuccess: options.onSuccess }),
    ...(options.onFailure === undefined ? {} : { onFailure: options.onFailure }),
    ...(job === undefined ? {} : { job }),
    handler: options.handler,
    trigger: (input: InferInput<InputSchema>, triggerOptions?: unknown) =>
      submitTask(descriptor as unknown as TaskDescriptorAny, input, triggerOptions),
  };
  if (hasErrorNames(errors)) defineNamedErrors(descriptor, errors ?? []);
  return deepFreeze(descriptor) as unknown as TaskDescriptor<
    Id,
    Version,
    InputSchema,
    OutputSchema,
    Dependencies,
    Errors,
    ProgressSchema,
    Streams,
    Execution
  >;
}
/** Checks a candidate for the branded task descriptor shape.
 * @param value - Candidate descriptor.
 * @returns True for a task descriptor with a supported reference.
 * @example isTaskDescriptorValue(candidate);
 */
export function isTaskDescriptorValue(value: unknown): value is TaskDescriptorAny {
  return (
    isRecord(value) &&
    isDescriptor(value, "task") &&
    isSchema(value.input) &&
    isSchema(value.output) &&
    value.execution !== undefined &&
    (value.execution === "durable" || value.execution === "retryable") &&
    typeof value.handler === "function" &&
    typeof value.version === "string" &&
    !hasOwn(value, "target") &&
    !hasOwn(value, "invoke")
  );
}
