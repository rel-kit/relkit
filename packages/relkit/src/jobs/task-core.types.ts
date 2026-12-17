import type {
  DeclaredList,
  IsListForm,
  ListClients,
  ListedNames,
  LooseDependencyList,
} from "../functions/dependency-names.types.js";
import type { EmailDescriptorAny } from "../emails/define-email.types.js";
import type { EmailClients } from "../emails/typed-client.types.js";
import type { PdfClients } from "../pdfs/client.types.js";
import type { PdfDescriptorAny } from "../pdfs/define-pdf.types.js";
import type { JobRefAny, TaskRefAny } from "../contracts/jobs.js";
import type {
  AgentClients,
  AgentRefAny,
  BucketClients,
  BucketRefAny,
  CacheClients,
  CacheRefAny,
  ChannelRefAny,
  DatabaseClients,
  DatabaseRefAny,
  EventClients,
  EventRefAny,
  ExportPropsContext,
  FunctionClients,
  FunctionRefAny,
  ResolvedApplicationEnv,
} from "../functions/index.js";
import type { ChannelClients } from "../realtime/channel-client.types.js";
import type {
  InvocationMetadata,
  PublicClock,
  PublicLogger,
  PublicTrace,
} from "../invocation/index.js";
import type { InferInput, StandardSchemaV1 } from "../schema/index.js";
import type { DurationInput } from "./duration.js";
import type { JobTriggerClients, TaskClients } from "./task-client.types.js";
import type { TaskAuthContext, TaskSleepOptions } from "./task-context-policy.types.js";

export type {
  JobDescriptorForThisTask,
  RunResultOptions,
  ServerTriggerOptions,
  TaskTriggerOptions,
  TriggerOptions,
} from "./trigger.types.js";

export type { DurationInput } from "./duration.js";
export type {
  TaskAuthContext,
  TaskRetryPolicy,
  NormalizedTaskRetryPolicy,
  TaskResources,
  TaskConcurrency,
  TaskSleepOptions,
} from "./task-context-policy.types.js";
export type {
  TaskProgressEmitter,
  TaskStreamEmitter,
  TaskStreamItem,
  TaskProgressInput,
  TaskProgressOutput,
  TaskStreamInput,
  TaskStreamOutput,
  TaskStreamEmitters,
  TaskStreamFrames,
} from "./task-emission.types.js";
import type { TaskProgressEmitter, TaskStreamEmitters } from "./task-emission.types.js";
export type {
  InputOf,
  JobTriggerClients,
  OutputOf,
  TaskClientFor,
  TaskClients,
} from "./task-client.types.js";

/** Whether a task uses durable or retryable execution. */
export type TaskExecution = "durable" | "retryable";
/** Human-readable MiB or GiB memory quantity for task resources. */
export type MemoryInput = `${number} MiB` | `${number} GiB`;
/** Event names registered for the application. */
export type PublishedEventName = Extract<keyof Relkit.EventRegistry, string>;

type RegisteredContext<
  Key extends PropertyKey,
  Fallback,
> = Key extends keyof Relkit.ApplicationContextRegistry
  ? Relkit.ApplicationContextRegistry[Key]
  : Fallback;

/** The earlier form of a task's `dependencies`: imported descriptors keyed by local name. */
export interface TaskDependencyMap {
  readonly functions?: Readonly<Record<string, FunctionRefAny>>;
  readonly events?: Readonly<Record<string, EventRefAny>>;
  readonly channels?: Readonly<Record<string, ChannelRefAny>>;
  readonly databases?: Readonly<Record<string, DatabaseRefAny>>;
  readonly tasks?: Readonly<Record<string, TaskRefAny>>;
  readonly jobs?: Readonly<Record<string, JobRefAny>>;
  readonly agents?: Readonly<Record<string, AgentRefAny>>;
  readonly buckets?: Readonly<Record<string, BucketRefAny>>;
  readonly cache?: Readonly<Record<string, CacheRefAny>>;
  /** Emails the task sends (Labs). */
  readonly emails?: Readonly<Record<string, EmailDescriptorAny>>;
  /** PDFs the task renders (Labs). */
  readonly pdfs?: Readonly<Record<string, PdfDescriptorAny>>;
}

/** Resources a task declares before it can run: lists of names, or the earlier maps (design D3). */
export type TaskDependencies = TaskDependencyMap | LooseDependencyList;

/** Stable run identity and attempt metadata available to a task. */
export interface TaskRunContext {
  readonly runId: string;
  readonly jobId: string;
  readonly taskId: string;
  readonly taskVersion: string;
  readonly buildId: string;
  readonly service: string;
  readonly attempt: number;
  readonly acceptedAt: string;
  readonly scheduledFor?: string;
  readonly parentRunId?: string;
  readonly acceptanceIdentity?: string;
}

/** The earlier form's clients, keyed by local name, with the ambient registered values. */
interface TaskMapClients<Dependencies extends TaskDependencyMap> {
  readonly functions: FunctionClients<Dependencies["functions"]>;
  readonly tasks: TaskClients<Dependencies["tasks"]>;
  readonly jobs: JobTriggerClients<Dependencies["jobs"]>;
  readonly channels: ChannelClients<Dependencies["channels"]>;
  readonly databases: DatabaseClients<Dependencies["databases"]>;
  readonly agents: AgentClients<Dependencies["agents"]>;
  readonly buckets: BucketClients<Dependencies["buckets"]>;
  readonly cache: CacheClients<Dependencies["cache"]>;
  readonly events: EventClients<Dependencies["events"]>;
  /** Emails the task sends (Labs). */
  readonly emails: EmailClients<Dependencies["emails"]>;
  /** PDFs the task renders (Labs). */
  readonly pdfs: PdfClients<Dependencies["pdfs"]>;
  readonly database: RegisteredContext<"database", Readonly<Record<string, never>>>;
  readonly constants: RegisteredContext<"constants", Readonly<Record<string, never>>>;
  readonly prompts: RegisteredContext<"prompts", Readonly<Record<string, never>>>;
}

/** The default database, on the list form's context only when `databases` lists `"database"`. */
type TaskListDatabase<D> =
  "database" extends ListedNames<DeclaredList<D, "databases">>
    ? { readonly database: RegisteredContext<"database", Readonly<Record<string, never>>> }
    : {};

/** Common invocation context shared by task handlers and hooks; clients follow the form used. */
export type TaskContextBase<Dependencies extends TaskDependencies = {}> = {
  readonly run: TaskRunContext;
  readonly invocation: InvocationMetadata;
  readonly signal: AbortSignal;
  readonly env: ResolvedApplicationEnv;
  readonly log: PublicLogger;
  readonly trace: PublicTrace;
  readonly time: PublicClock;
  readonly auth: RegisteredContext<"auth", TaskAuthContext>;
  readonly idempotencyKey: (operation: string) => string;
} & ExportPropsContext &
  (IsListForm<Dependencies> extends true
    ? ListClients<Dependencies> & TaskListDatabase<Dependencies>
    : TaskMapClients<Dependencies extends TaskDependencyMap ? Dependencies : {}>);

/** Named item schemas used to validate task stream emissions. */
export type TaskStreamSchemas = Readonly<Record<string, StandardSchemaV1>>;

/** Execution context assembled from the task's declared dependencies and capabilities. */
export type TaskContext<
  Execution extends TaskExecution = TaskExecution,
  Dependencies extends TaskDependencies = {},
  ProgressSchema extends StandardSchemaV1 | undefined = undefined,
  Streams extends TaskStreamSchemas = {},
> = TaskContextBase<Dependencies> &
  (Execution extends "durable"
    ? {
        readonly sleep: (duration: DurationInput, options: TaskSleepOptions) => Promise<void>;
        readonly sleepUntil: (instant: string, options: TaskSleepOptions) => Promise<void>;
      }
    : {}) &
  ([ProgressSchema] extends [StandardSchemaV1]
    ? { readonly progress: TaskProgressEmitter<InferInput<ProgressSchema>> }
    : {}) &
  ([keyof Streams] extends [never] ? {} : { readonly streams: TaskStreamEmitters<Streams> });

/** Invocation context visible to task lifecycle hooks. */
export type TaskHookContext<Dependencies extends TaskDependencies = {}> =
  TaskContextBase<Dependencies>;
