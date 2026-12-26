import { getDescriptorIdentity } from "../invocation/index.js";
import type { TaskContextBase, TaskDescriptorAny } from "../jobs/index.js";
import type { DependencyDeclarations } from "./dependencies.types.js";
import type { InvocationTarget } from "./invoke-types.js";
import type { TaskExecutorOptions } from "./task-executor.types.js";

/**
 * Adapts a registered native task to the shared invocation kernel.
 * @param task - Task descriptor whose handler and schemas remain authoritative.
 * @param options - Generation publication metadata.
 * @returns A target retaining validation, declared dependencies and errors, and publication contracts.
 */
export function taskTarget(
  task: TaskDescriptorAny,
  options: TaskExecutorOptions,
): InvocationTarget<unknown, unknown, TaskContextBase> {
  return {
    // The stored ID: a task's `id` may be its word (design D1).
    id: `task.${getDescriptorIdentity(task)}`,
    input: task.input,
    output: task.output,
    ...(task.errors === undefined ? {} : { errors: task.errors }),
    ...(task.dependencies === undefined
      ? {}
      : { dependencies: task.dependencies as unknown as DependencyDeclarations }),
    handler: (input, context) =>
      (task.handler as (value: never, context: TaskContextBase) => unknown)(
        input as never,
        context as TaskContextBase,
      ),
  };
}
