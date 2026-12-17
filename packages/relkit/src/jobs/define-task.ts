import type { DependencyNameValidation } from "../functions/dependency-names.types.js";
import type { DeclaredError, ResolvedErrors } from "../functions/reference-names.types.js";
import type { ErrorDescriptorAny } from "../functions/index.js";
import type { StandardSchemaV1 } from "../schema/index.js";
import { Effect, Result, Schema } from "effect";
import { defineTaskValue, isTaskDescriptorValue } from "./define-task-value.js";
import { observeJobs } from "./jobs-observability.js";
import type {
  DefineTaskCallOptions,
  DefineTaskOptions,
  PublishedEventName,
  TaskDependencies,
  TaskDescriptor,
  TaskDescriptorAny,
  TaskExecution,
  TaskForm,
  TaskStreamSchemas,
} from "./task-types.js";
import { keepDefinition, keepingDefinitions } from "../invocation/kept-definition.js";
/** Expected task definition failure, retaining the original validation error.
 * @example if (error instanceof TaskDefinitionFailure) console.log(error.message);
 */
export class TaskDefinitionFailure extends Schema.TaggedError<TaskDefinitionFailure>()(
  "Jobs.TaskDefinitionFailure",
  { cause: Schema.Defect() },
) {}
/** Defines an immutable task descriptor in Effect.
 * @param options - Task identity, schemas, handler, and execution policy.
 * @returns A task descriptor or TaskDefinitionFailure.
 * @example Effect.runSync(defineTaskEffect({ id: "send", version: "1", input, output, handler }));
 */
export const defineTaskEffect = keepingDefinitions(
  Effect.fn("Jobs.defineTask")(
    <
      const Id extends string,
      const Version extends string,
      const InputSchema extends StandardSchemaV1,
      const OutputSchema extends StandardSchemaV1,
      const Dependencies extends TaskDependencies = {},
      const Errors extends readonly DeclaredError[] = readonly [],
      const ProgressSchema extends StandardSchemaV1 | undefined = undefined,
      const Streams extends TaskStreamSchemas = {},
      const Execution extends TaskExecution = TaskExecution,
    >(
      options: DefineTaskCallOptions<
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
    ) =>
      observeJobs(
        "task.define",
        Effect.try({
          try: () =>
            // The call options are the same object; only `execution` is declared apart.
            defineTaskValue(
              options as DefineTaskOptions<
                Id,
                Version,
                InputSchema,
                OutputSchema,
                Dependencies,
                ResolvedErrors<Errors>,
                ProgressSchema,
                Streams,
                TaskForm<Execution>
              >,
            ),
          catch: (cause) => new TaskDefinitionFailure({ cause }),
        }),
      ),
  ),
  () => defineTask,
);
/** Declares a typed immutable task with an execution contract and handler.
 * @param options - Task identity, schemas, handler, and execution policy.
 * @returns A frozen task descriptor.
 * @throws Original validation error for invalid definitions.
 * @example
 * ```ts
 * import { defineTask } from "relkit/jobs";
 * import { s } from "relkit/schema";
 * const echo = defineTask({
 *   id: "echo", version: "1", input: s.string(), output: s.string(),
 *   execution: "retryable", handler: async (input) => input,
 * });
 * ```
 * @category Jobs
 * @since 0.4.1
 */
export function defineTask<
  const Id extends string,
  const Version extends string,
  const InputSchema extends StandardSchemaV1,
  const OutputSchema extends StandardSchemaV1,
  const Dependencies extends TaskDependencies = {},
  const Errors extends readonly DeclaredError[] = readonly [],
  const ProgressSchema extends StandardSchemaV1 | undefined = undefined,
  const Streams extends TaskStreamSchemas = {},
  const Execution extends TaskExecution = TaskExecution,
>(
  options: DefineTaskCallOptions<
    Id,
    Version,
    InputSchema,
    OutputSchema,
    Dependencies,
    Errors,
    ProgressSchema,
    Streams,
    Execution
  > &
    DependencyNameValidation<NoInfer<Dependencies>>,
): TaskDescriptor<
  Id,
  Version,
  InputSchema,
  OutputSchema,
  Dependencies,
  ResolvedErrors<Errors>,
  ProgressSchema,
  Streams,
  TaskForm<Execution>
> {
  const result = Effect.runSync(Effect.result(defineTaskEffect(options)));
  if (Result.isFailure(result)) throw result.failure.cause;
  return keepDefinition(result.success, defineTask, options);
}
/** Checks a task descriptor candidate in Effect.
 * @param value - Untrusted candidate.
 * @returns True for a valid task descriptor; no expected failure.
 * @example Effect.runSync(isTaskDescriptorEffect(value));
 */
export const isTaskDescriptorEffect = Effect.fn("Jobs.isTaskDescriptor")((value: unknown) =>
  observeJobs(
    "task.isDescriptor",
    Effect.sync(() => isTaskDescriptorValue(value)),
  ),
);
/** Synchronous task descriptor type guard.
 * @param value - Untrusted candidate.
 * @returns True for a valid task descriptor.
 * @example if (isTaskDescriptor(value)) console.log(value.id);
 */
export function isTaskDescriptor(value: unknown): value is TaskDescriptorAny {
  return Effect.runSync(isTaskDescriptorEffect(value));
}
/** Asserts a task descriptor in Effect.
 * @param value - Untrusted candidate.
 * @returns Void or TaskDefinitionFailure.
 * @example Effect.runSync(assertTaskDescriptorEffect(task));
 */
export const assertTaskDescriptorEffect = Effect.fn("Jobs.assertTaskDescriptor")((value: unknown) =>
  observeJobs(
    "task.assertDescriptor",
    Effect.gen(function* () {
      if (yield* isTaskDescriptorEffect(value)) return;
      return yield* new TaskDefinitionFailure({
        cause: new TypeError("Job task must be a task descriptor"),
      });
    }),
  ),
);
/** Synchronous task descriptor assertion.
 * @param value - Untrusted candidate.
 * @returns Nothing when valid.
 * @throws TypeError for invalid descriptors.
 * @example assertTaskDescriptor(task);
 */
export function assertTaskDescriptor(value: unknown): asserts value is TaskDescriptorAny {
  const result = Effect.runSync(Effect.result(assertTaskDescriptorEffect(value)));
  if (Result.isFailure(result)) throw result.failure.cause;
}
