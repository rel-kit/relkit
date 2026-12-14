import type {
  DeclaredError,
  FailContext,
  ResolvedErrors,
} from "../functions/reference-names.types.js";
import type { DescriptorBase, DescriptorMetadata, MaybePromise } from "../contracts/index.js";
import type { RunHandle, TaskRef } from "../contracts/jobs.js";
import type { DeclaredErrorsOf, ErrorDescriptorAny, FunctionFailure } from "../functions/index.js";
import type { InferInput, InferOutput, StandardSchemaV1 } from "../schema/index.js";
import type { DurationInput } from "./duration.js";
import type { TaskJobOptions } from "./task-job.types.js";
import type {
  NormalizedTaskRetryPolicy,
  TaskContext,
  TaskDependencies,
  TaskExecution,
  TaskHookContext,
  TaskSleepOptions,
  TaskStreamSchemas,
  TaskTriggerOptions,
  TaskResources,
  TaskConcurrency,
  TaskRetryPolicy,
  PublishedEventName,
} from "./task-core.types.js";
import type {
  TaskFailureHook,
  TaskHandler,
  TaskHandlerResult,
  TaskObservation,
  TaskStartHook,
  TaskSuccessHook,
} from "./task-definition-support.types.js";
export type {
  TaskInput,
  TaskOutput,
  TaskCallerInput,
  TaskCanonicalInput,
  TaskRawHandlerOutput,
  TaskValidatedOutput,
} from "./task-definition-inference.types.js";

export type {
  TaskFailureHook,
  TaskHandler,
  TaskHandlerResult,
  TaskObservation,
  TaskStartHook,
  TaskSuccessHook,
} from "./task-definition-support.types.js";

type ValidTaskDependencies<Dependencies extends TaskDependencies> =
  "functions" extends keyof Dependencies
    ? never
    : "events" extends keyof Dependencies
      ? never
      : Dependencies;

type CanonicalInputKey<Schema extends StandardSchemaV1> = string extends keyof InferOutput<Schema>
  ? string
  : Extract<keyof InferOutput<Schema>, string>;

/** Authoring contract for task schemas, dependencies, hooks, and execution policy. */
export interface DefineTaskOptions<
  Id extends string,
  Version extends string,
  InputSchema extends StandardSchemaV1,
  OutputSchema extends StandardSchemaV1,
  Dependencies extends TaskDependencies = {},
  Errors extends readonly ErrorDescriptorAny[] = readonly [],
  ProgressSchema extends StandardSchemaV1 | undefined = undefined,
  Streams extends TaskStreamSchemas = {},
  Execution extends TaskExecution = "durable",
> extends DescriptorMetadata {
  /** Stable ID of the task; keep it unchanged when the file moves. */
  readonly id?: Id;
  /** Identifies a compatible definition of the task, not a deployment build. */
  readonly version: Version;
  /** Schema of the input a run is started with. */
  readonly input: InputSchema;
  /** Schema that checks the stored input unchanged; needed when `input` transforms its value. */
  readonly inputWire?: StandardSchemaV1<InferOutput<InputSchema>, InferOutput<InputSchema>>;
  /** Schema of the run's result. */
  readonly output: OutputSchema;
  /** Declared errors the handler may return or throw. */
  readonly errors?: Errors;
  /** `durable` (the default) may sleep and resume; `retryable` runs again from the start. */
  readonly execution?: Execution;
  /** Everything the handler calls, by kind; each entry becomes a client on `context`. */
  readonly dependencies?: ValidTaskDependencies<Dependencies>;
  /** Schema of the progress values the handler reports through `context.progress`. */
  readonly progress?: ProgressSchema;
  /** Named streams the handler writes to through `context.streams`, each with its item schema. */
  readonly streams?: Streams;
  /** Requires progress (`"durable"`) or streams (`"history"`) to be kept, not only sent live. */
  readonly observation?: TaskObservation<Streams, ProgressSchema>;
  /** Attempts and backoff after a failure. Defaults to 3 attempts, 1 to 30 seconds apart. */
  readonly retry?: TaskRetryPolicy;
  /** The least CPU and memory a worker needs to run the task. */
  readonly resources?: TaskResources;
  /** Most runs at once; with `key`, the limit applies per value of that input field. */
  readonly concurrency?: TaskConcurrency<CanonicalInputKey<InputSchema>>;
  /** Longest active time of one attempt; time asleep or waiting to retry does not count. */
  readonly maxDuration?: DurationInput;
  /** Longest total time from the acceptance of a run, including delays, sleep and retries. */
  readonly maxElapsed?: DurationInput;
  /** Schedules, client policy, admission and connection of the task's implicit job, so the task
   * needs no job file; the job keeps the name and durable ID it has without this option. */
  readonly job?: TaskJobOptions<InputSchema, Streams>;
  /** Runs before the handler starts, with the validated input. */
  readonly onStart?: TaskStartHook<InputSchema, Dependencies>;
  /** Runs after the handler returns and its output is validated. */
  readonly onSuccess?: TaskSuccessHook<OutputSchema, Dependencies>;
  /** Runs after an attempt fails, with its error; not only after the last attempt. */
  readonly onFailure?: TaskFailureHook<Dependencies>;
  /** The task's work: receives the validated input and `context`, returns the output. */
  readonly handler: TaskHandler<
    InputSchema,
    OutputSchema,
    Execution,
    Dependencies,
    Errors,
    ProgressSchema,
    Streams
  >;
}

/** The form a `defineTask` call selects: the value of `execution`, or `durable` when the call
 * leaves it out. The call's type parameter is then every form, which is also what an editor reads
 * for suggestions while the option is being typed.
 * @example type Form = TaskForm<"retryable">;
 */
export type TaskForm<Execution extends TaskExecution> = [TaskExecution] extends [Execution]
  ? "durable"
  : Execution;

/** The options of one `defineTask` call. `execution` is declared here, outside
 * {@link DefineTaskOptions}, so that it alone selects the form the other options are typed by.
 * @example const options: DefineTaskCallOptions<"send", "1", typeof input, typeof output> = { id: "send", version: "1", input, output, handler };
 */
export type DefineTaskCallOptions<
  Id extends string,
  Version extends string,
  InputSchema extends StandardSchemaV1,
  OutputSchema extends StandardSchemaV1,
  Dependencies extends TaskDependencies = {},
  Errors extends readonly DeclaredError[] = readonly [],
  ProgressSchema extends StandardSchemaV1 | undefined = undefined,
  Streams extends TaskStreamSchemas = {},
  Execution extends TaskExecution = TaskExecution,
> = Omit<
  DefineTaskOptions<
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
  "execution" | "errors" | "handler"
> & {
  /** Declared errors the handler may return or throw: their names, such as `"orders.notFound"`,
   * or the imported errors. */
  readonly errors?: Errors;
  /** The task's work: receives the validated input and `context`, returns the output. With errors
   * listed by name, `context.fail` raises them. */
  readonly handler: TaskHandler<
    InputSchema,
    OutputSchema,
    TaskForm<Execution>,
    Dependencies,
    ResolvedErrors<Errors>,
    ProgressSchema,
    Streams,
    FailContext<Errors>
  >;
  /** `durable` (the default) may sleep and resumes after a restart; `retryable` runs again from
   * the start. */
  readonly execution?: Execution;
};

/** Validated task definition with an attached trigger operation. */
export interface TaskDescriptor<
  Id extends string,
  Version extends string,
  InputSchema extends StandardSchemaV1,
  OutputSchema extends StandardSchemaV1,
  Dependencies extends TaskDependencies = {},
  Errors extends readonly ErrorDescriptorAny[] = readonly [],
  ProgressSchema extends StandardSchemaV1 | undefined = undefined,
  Streams extends TaskStreamSchemas = {},
  Execution extends TaskExecution = TaskExecution,
>
  extends DescriptorBase<"task", Id>, TaskRef<Id, InputSchema, OutputSchema, Errors> {
  readonly version: Version;
  readonly execution: Execution;
  readonly inputWire?: StandardSchemaV1<InferOutput<InputSchema>, InferOutput<InputSchema>>;
  readonly dependencies?: Dependencies;
  readonly progress?: ProgressSchema;
  readonly streams?: Streams;
  readonly observation?: TaskObservation<Streams, ProgressSchema>;
  readonly retry: NormalizedTaskRetryPolicy;
  readonly resources?: TaskResources;
  readonly concurrency?: TaskConcurrency<CanonicalInputKey<InputSchema>>;
  readonly maxDuration?: DurationInput;
  readonly maxElapsed?: DurationInput;
  readonly onStart?: TaskStartHook<InputSchema, Dependencies>;
  readonly onSuccess?: TaskSuccessHook<OutputSchema, Dependencies>;
  readonly onFailure?: TaskFailureHook<Dependencies>;
  readonly handler: TaskHandler<
    InputSchema,
    OutputSchema,
    Execution,
    Dependencies,
    Errors,
    ProgressSchema,
    Streams
  >;
  readonly trigger: (
    input: InferInput<InputSchema>,
    options?: TaskTriggerOptions<TaskRef<Id, InputSchema, OutputSchema, Errors>>,
  ) => Promise<RunHandle>;
}

/** Task descriptor widened for registry and runtime boundaries. */
export type TaskDescriptorAny = DescriptorBase<"task", string> &
  TaskRef<string, StandardSchemaV1, StandardSchemaV1, readonly ErrorDescriptorAny[]> & {
    readonly version: string;
    readonly execution: TaskExecution;
    readonly inputWire?: StandardSchemaV1 | undefined;
    readonly dependencies?: TaskDependencies | undefined;
    readonly progress?: StandardSchemaV1 | undefined;
    readonly streams?: TaskStreamSchemas | undefined;
    readonly observation?: TaskObservation | undefined;
    readonly retry: NormalizedTaskRetryPolicy;
    readonly resources?: TaskResources | undefined;
    readonly concurrency?: TaskConcurrency | undefined;
    readonly maxDuration?: DurationInput | undefined;
    readonly maxElapsed?: DurationInput | undefined;
    readonly onStart?: (...args: never[]) => Promise<void>;
    readonly onSuccess?: (...args: never[]) => Promise<void>;
    readonly onFailure?: (...args: never[]) => Promise<void>;
    readonly handler: (...args: never[]) => unknown;
    readonly trigger: (...args: never[]) => Promise<RunHandle>;
  };
