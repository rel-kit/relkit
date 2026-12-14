/**
 * The `job` option of `defineTask` (design D12): the schedules, client policy, admission and
 * connection of the implicit job an unbound task receives. The compiler copies them onto that job,
 * whose name and durable ID stay those the task's implicit job has without the option.
 */
import type { InferInput, InferOutput, StandardSchemaV1 } from "../schema/index.js";
import type { JobAdmission, JobClientAccess, JobServiceSelection } from "./job.types.js";
import type { ScheduleDefinition } from "./schedule.types.js";
import type { TaskStreamSchemas } from "./task-types.js";

/** Configures a task's implicit job; a task with `job` needs no job file.
 * @example const job: TaskJobOptions<typeof input> = { schedules: [{ id: "daily", cron: "0 0 * * *", input: {} }] };
 */
export interface TaskJobOptions<
  InputSchema extends StandardSchemaV1 = StandardSchemaV1,
  Streams extends TaskStreamSchemas = {},
> extends JobServiceSelection {
  /** Schedules that start runs of the task, each with its `input` and a cron rule or an interval. */
  readonly schedules?: readonly ScheduleDefinition<InferInput<InputSchema>>[];
  /** How a run is accepted: a start time in the past, and the input field that deduplicates. */
  readonly admission?: JobAdmission<InferOutput<InputSchema>>;
  /** What the generated client may do with the job; the job is private when omitted. */
  readonly client?: JobClientAccess<Streams>;
}
