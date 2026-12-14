/**
 * A job that names its task (design D10): `defineJob({ name, task: "orders.exportOrders" })`. The task
 * is not imported, so it is known only once the generated manifest binds it. The descriptor keeps
 * the name under `taskName`, which the compiler reads to resolve the same task node an import gives,
 * and reads `task`, its schemas and its execution through getters that look the task up by name.
 * Schedules, admission and client policy are checked for shape here and against the task's schemas
 * on the first read after the bind, so a mismatch fails the application's start, not a later run.
 */
import { createDescriptorBase, deepFreeze, normalizeId } from "../contracts/index.js";
import { isDescriptorName, namedDescriptorLookup } from "../invocation/descriptor-names.js";
import { assertTaskDescriptor } from "./define-task.js";
import { copyAdmission, copyClient } from "./job-validation.js";
import type { JobDescriptorAny } from "./job.types.js";
import type { ClientDeclarations } from "./job-validation.types.js";
import { copySchedules } from "./schedule-validation.js";
import { submitJob } from "./submission.js";
import { defineWordName } from "./job-default-name.js";
import type { TaskDescriptorAny } from "./task-types.js";

/** The options of a named job, after the fields every job shares are checked. */
interface NamedJobInput {
  readonly name: string | undefined;
  readonly id: string;
  readonly task: string;
  readonly options: Readonly<Record<string, unknown>>;
  readonly service?: string;
}

/** Stands for a schema in the shape-only check of a client policy. */
const SHAPE_ONLY = Object.freeze({});

/** The fields a job copies from its task, read through the named lookup. */
const TASK_FIELDS = [
  "input",
  "output",
  "errors",
  "progress",
  "streams",
  "execution",
  "observation",
];

/**
 * Builds a job whose task is a name.
 * @param input - Name, ID, task name, the authored options and the selected connection.
 * @returns A frozen job descriptor whose task fields resolve after the manifest binds the task.
 * @throws TypeError when the task is not a name, or when the policies are malformed.
 */
export function defineNamedJobValue(input: NamedJobInput): JobDescriptorAny {
  if (!isDescriptorName(input.task))
    throw new TypeError(
      `Job task ${JSON.stringify(input.task)} is not a name such as "orders.exportOrders"`,
    );
  const { options } = input;
  // Shape only: the schemas these depend on are the task's, checked once it is bound.
  const schedules = copySchedules(options.schedules);
  const admission = copyAdmission(options.admission);
  const lookup = namedDescriptorLookup("task", input.task);
  let checked = false;
  // Before the bind the task is unknown: the getters give undefined, so copying the descriptor (as
  // the compiler's tests do) reads nothing; the compiler resolves `taskName` itself.
  const task = (): TaskDescriptorAny | undefined => {
    const found = lookup();
    if (found === undefined) return undefined;
    assertTaskDescriptor(found);
    if (!checked) checkPolicies(options, found);
    checked = true;
    return found;
  };
  const descriptor: Record<string, unknown> = {
    ...createDescriptorBase("job", normalizeId(input.id), options),
    taskName: input.task,
    ...(input.service === undefined ? {} : { service: input.service }),
    ...(options.default === undefined ? {} : { default: options.default }),
    ...(schedules === undefined ? {} : { schedules }),
    ...(admission === undefined ? {} : { admission }),
    trigger: (value: unknown, triggerOptions?: unknown) =>
      submitJob(descriptor as unknown as JobDescriptorAny, value, triggerOptions),
  };
  defineWordName(descriptor, input.name);
  const client = copyClient(options.client, shapeDeclarations(options.client));
  if (client !== undefined) descriptor.client = client;
  Object.defineProperty(descriptor, "task", { enumerable: true, get: task });
  for (const field of TASK_FIELDS)
    Object.defineProperty(descriptor, field, {
      enumerable: true,
      get: () => (task() as unknown as Readonly<Record<string, unknown>> | undefined)?.[field],
    });
  return deepFreeze(descriptor) as unknown as JobDescriptorAny;
}

/**
 * Checks schedules, admission and client policy against the bound task, as an imported task's job
 * is checked when it is defined.
 * @param options - The authored job options.
 * @param task - The bound task.
 * @throws TypeError or the policy's validation error on a mismatch.
 */
function checkPolicies(options: Readonly<Record<string, unknown>>, task: TaskDescriptorAny): void {
  const canonicalSchema = task.inputWire ?? task.input;
  copySchedules(options.schedules, { callerSchema: task.input, canonicalSchema });
  copyAdmission(options.admission, canonicalSchema);
  copyClient(options.client, { progress: task.progress, streams: task.streams });
}

/**
 * Declarations that accept every progress field and stream a client policy names, so that the
 * policy is checked for shape before the task is known.
 * @param client - The authored client policy.
 * @returns Declarations for a shape-only check.
 */
function shapeDeclarations(client: unknown): ClientDeclarations {
  const streams = (client as { readonly streams?: unknown } | undefined)?.streams;
  const names = Array.isArray(streams) ? streams.filter((name) => typeof name === "string") : [];
  return {
    progress: SHAPE_ONLY,
    streams: Object.fromEntries(names.map((name: string) => [name, SHAPE_ONLY])),
  };
}
