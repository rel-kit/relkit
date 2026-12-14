import { createDescriptorBase, deepFreeze, isDescriptor, normalizeId } from "../contracts/index.js";
import { assertTaskDescriptor, isTaskDescriptor } from "./define-task.js";
import { copyAdmission, copyClient } from "./job-validation.js";
import { copySchedules } from "./schedule-validation.js";
import type {
  DefineJobOptions,
  JobDescriptor,
  JobDescriptorAny,
  JobTask,
  ScheduleDefinition,
} from "./job.types.js";
import { defineWordName, jobIdentity } from "./job-default-name.js";
import type { TaskName } from "../functions/reference-names.types.js";
import type { TaskDescriptorAny } from "./task-types.js";
import { submitJob } from "./submission.js";
import { defineNamedJobValue } from "./define-named-job.js";
const forbiddenJobFields = [
  "handler",
  "target",
  "invoke",
  "input",
  "output",
  "errors",
  "execution",
  "dependencies",
  "publishes",
  "progress",
  "streams",
  "observation",
  "retry",
  "resources",
  "concurrency",
  "maxDuration",
  "maxElapsed",
  "onStart",
  "onSuccess",
  "onFailure",
] as const;
/**
 * Binds a task to a named job with immutable scheduling and client policy metadata.
 *
 * @example
 * ```ts
 * import { defineJob } from "relkit/jobs";
 * import { defineTask } from "relkit/tasks";
 * import { s } from "relkit/schema";
 * const task = defineTask({
 *   id: "receipts.send",
 *   version: "1",
 *   input: s.object({ orderId: s.string() }),
 *   output: s.object({ sent: s.boolean() }),
 *   handler: async () => ({ sent: true }),
 * });
 * const job = defineJob({ name: "sendReceipt", task });
 * void job;
 * ```
 * @category Jobs
 * @since 0.4.1
 */
export function defineJobValue<
  const Name extends string,
  const Task extends TaskDescriptorAny | TaskName,
  const Id extends string = Name,
>(options: DefineJobOptions<Name, Task, Id>): JobDescriptor<Name, Id, JobTask<Task>> {
  if (!isRecord(options)) throw new TypeError("Job options must be an object");
  for (const field of forbiddenJobFields) {
    if (hasOwn(options, field)) throw new TypeError(`Jobs cannot own task field ${field}`);
  }
  for (const field of ["profile", "service"] as const)
    if (hasOwn(options, field))
      throw new TypeError(`"${field}" is not a defineJob option. Use connection.`);
  const identity = jobIdentity(options.name, options.id);
  const name = identity.name as Name | undefined;
  const id = identity.id as unknown as Id;
  const service = options.connection === undefined ? undefined : normalizeId(options.connection);
  if (typeof options.task === "string")
    return defineNamedJobValue({
      name,
      id,
      task: options.task,
      options: options as unknown as Readonly<Record<string, unknown>>,
      ...(service === undefined ? {} : { service }),
    }) as unknown as JobDescriptor<Name, Id, JobTask<Task>>;
  assertTaskDescriptor(options.task);
  const task: TaskDescriptorAny = options.task;
  const canonicalInput = task.inputWire ?? task.input;
  const schedules = copySchedules(options.schedules, {
    callerSchema: task.input,
    canonicalSchema: canonicalInput,
  }) as readonly ScheduleDefinition<unknown>[] | undefined;
  const admission = copyAdmission(options.admission, canonicalInput);
  const client = copyClient(options.client, {
    progress: task.progress,
    streams: task.streams,
  });
  const base = createDescriptorBase("job", id, options);
  const descriptor: Record<string, unknown> = {
    ...base,
    task,
    input: task.input,
    output: task.output,
    ...(task.errors === undefined ? {} : { errors: task.errors }),
    ...(task.progress === undefined ? {} : { progress: task.progress }),
    ...(task.streams === undefined ? {} : { streams: task.streams }),
    execution: task.execution,
    ...(task.observation === undefined ? {} : { observation: task.observation }),
    ...(service === undefined ? {} : { service }),
    ...(options.default === undefined ? {} : { default: options.default }),
    ...(schedules === undefined ? {} : { schedules }),
    ...(admission === undefined ? {} : { admission }),
    ...(client === undefined ? {} : { client }),
    trigger: (
      input: Parameters<JobDescriptor<Name, Id, JobTask<Task>>["trigger"]>[0],
      triggerOptions?: unknown,
    ) => submitJob(descriptor as unknown as JobDescriptorAny, input, triggerOptions),
  };
  defineWordName(descriptor, name);
  return deepFreeze(descriptor) as unknown as JobDescriptor<Name, Id, JobTask<Task>>;
}
/** Checks the runtime descriptor brand and task association.
 * @param value - Candidate descriptor.
 * @returns True for a job descriptor with a task descriptor.
 * @example isJobDescriptorValue(candidate);
 */
export function isJobDescriptorValue(value: unknown): value is JobDescriptorAny {
  if (!isRecord(value) || !isDescriptor(value, "job")) return false;
  // A job that names its task is a job before the bind; reading `task` then gives undefined.
  if (typeof value.taskName === "string") return true;
  return isTaskDescriptor(value.task);
}
function hasOwn(value: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}
function isRecord(value: unknown): value is Record<PropertyKey, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
