/**
 * A task's `job` option in the compiler (design D12). The option configures the implicit job that
 * discovery (`discover.ts`) gives the task: its schedules, admission, client policy and connection
 * are copied onto that job, whose name and durable ID stay those it has without the option. A task
 * whose `job` meets an explicit job that is its designated default fails the check, naming both.
 */
import { add } from "../normalize-pass-utils.js";
import { isRecord } from "../normalize-utils.js";
import {
  NORMALIZE_CODES,
  type NormalizedDescriptor,
  type NormalizationWork,
} from "../normalize-types.js";

/** The fields of a task's `job` that the implicit job takes, as `defineTask` stored them. */
const JOB_FIELDS = ["schedules", "admission", "client", "service"] as const;

/**
 * The implicit job's fields that a task's `job` sets.
 * @param taskValue - The task's evaluated metadata.
 * @returns The copied fields, and `private: false` when the option gives a client policy.
 */
export function taskJobFields(taskValue: Readonly<Record<string, unknown>>): {
  readonly fields: Readonly<Record<string, unknown>>;
  readonly exposed: boolean;
} {
  const job = isRecord(taskValue.job) ? taskValue.job : {};
  const fields: Record<string, unknown> = {};
  for (const key of JOB_FIELDS) if (job[key] !== undefined) fields[key] = job[key];
  return { fields, exposed: job.client !== undefined };
}

/**
 * Reports a task with `job` whose designated default is an explicit job: the job that sets
 * `default: true`, or the only job that binds the task.
 * @param work - Normalization state that receives the finding.
 * @param task - The task.
 * @param bound - The explicit jobs that bind the task.
 * @returns Whether the conflict was reported; the caller then makes no implicit job.
 */
export function reportTaskJobConflict(
  work: NormalizationWork,
  task: NormalizedDescriptor,
  bound: readonly NormalizedDescriptor[],
): boolean {
  if (!isRecord(task.value) || task.value.job === undefined) return false;
  const marked = bound.find((job) => isRecord(job.value) && job.value.default === true);
  const designated = marked ?? (bound.length === 1 ? bound[0] : undefined);
  if (designated === undefined) return false;
  add(
    work,
    task,
    NORMALIZE_CODES.jobBinding,
    `Task "${task.id}" (${task.source.file}) sets job, and the job "${designated.id}" (${designated.source.file}) is its default.`,
    "error",
    designated,
    "Keep one: move the job file's options into the task's job, or remove job from the task.",
  );
  return true;
}
