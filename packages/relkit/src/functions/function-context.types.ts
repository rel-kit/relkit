import type { EmailDescriptorAny } from "../emails/define-email.types.js";
import type { EmailClients } from "../emails/typed-client.types.js";
import type { PdfClients } from "../pdfs/client.types.js";
import type { PdfDescriptorAny } from "../pdfs/define-pdf.types.js";
import type {
  PublicClock as SharedPublicClock,
  PublicLogger as SharedPublicLogger,
  PublicTrace as SharedPublicTrace,
  InvocationMetadata as SharedInvocationMetadata,
  InvocationSource as SharedInvocationSource,
} from "../invocation/index.js";
import type { ChannelClients } from "../realtime/channel-client.types.js";
import type {
  DeclaredList,
  IsListForm,
  ListClients,
  ListedNames,
  LooseDependencyList,
} from "./dependency-names.types.js";
import type {
  AgentClients,
  BucketClients,
  CacheClients,
  DatabaseClients,
  EventClients,
  FunctionClients,
  JobClients,
  TaskClients,
} from "./clients.types.js";
import type {
  AgentRefAny,
  BucketRefAny,
  CacheRefAny,
  ChannelRefAny,
  DatabaseRefAny,
  EventRefAny,
  FunctionRefAny,
  JobRefAny,
  TaskRefAny,
} from "./types.js";

/** The earlier form of `dependencies`: imported descriptors keyed by local name.
 * @example const dependencies: FunctionDependencyMap = { functions: { priceOrder } };
 */
export interface FunctionDependencyMap {
  /** Functions the handler calls: `await context.functions.<name>(input)`. */
  readonly functions?: Readonly<Record<string, FunctionRefAny>>;
  /** Events the handler publishes: `await context.events.<name>.publish(payload)`. */
  readonly events?: Readonly<Record<string, EventRefAny>>;
  /** Realtime channels the handler triggers: `context.channels.<name>.trigger(...)`. */
  readonly channels?: Readonly<Record<string, ChannelRefAny>>;
  /** Database services besides the default one; `context.databases.<name>` holds the models. */
  readonly databases?: Readonly<Record<string, DatabaseRefAny>>;
  /** Tasks the handler starts: `context.tasks.<name>.trigger(input)` returns a run handle. */
  readonly tasks?: Readonly<Record<string, TaskRefAny>>;
  /** Jobs the handler starts: `context.jobs.<name>.trigger(input)` returns a run handle. */
  readonly jobs?: Readonly<Record<string, JobRefAny>>;
  /** Buckets the handler reads and writes, such as `context.buckets.<name>.put(key, bytes)`. */
  readonly buckets?: Readonly<Record<string, BucketRefAny>>;
  /** Caches the handler reads and writes, such as `context.cache.<name>.get(key)`. */
  readonly cache?: Readonly<Record<string, CacheRefAny>>;
  /** Agents the handler runs: `await context.agents.<name>(input)`. */
  readonly agents?: Readonly<Record<string, AgentRefAny>>;
  /** Emails the handler sends (Labs). */
  readonly emails?: Readonly<Record<string, EmailDescriptorAny>>;
  /** PDFs the handler renders (Labs). */
  readonly pdfs?: Readonly<Record<string, PdfDescriptorAny>>;
}

/** Everything a function may use, declared once: lists of names, or the earlier maps (design D3).
 * @example const dependencies = { functions: ["billing.charge"], cache: ["orders.prices"] } as const;
 */
export type FunctionDependencies = FunctionDependencyMap | LooseDependencyList;

/** Source category of a function invocation.
 * @example const source: InvocationSource = "tool";
 */
export type InvocationSource = SharedInvocationSource;
/** Trace and identity metadata for one invocation.
 * @example const metadata: InvocationMetadata = context.invocation;
 */
export type InvocationMetadata = SharedInvocationMetadata;
/** Application environment supplied to handlers.
 * @example const env: ResolvedApplicationEnv = context.env;
 */
export type ResolvedApplicationEnv = keyof Relkit.ApplicationEnv extends never
  ? Readonly<Record<string, unknown>>
  : Readonly<Relkit.ApplicationEnv>;

/** Logger exposed to application handlers.
 * @example const logger: PublicLogger = context.log;
 */
export type PublicLogger = SharedPublicLogger;
/** Clock exposed to application handlers.
 * @example const clock: PublicClock = context.time;
 */
export type PublicClock = SharedPublicClock;
/** Trace controls exposed to handlers.
 * @example const trace: PublicTrace = context.trace;
 */
export type PublicTrace = SharedPublicTrace;

declare global {
  namespace Relkit {
    interface ApplicationEnv {}
    interface ApplicationContextRegistry {}
    interface EventRegistry {}
    /** Database integrations add one entry mapping their service descriptor to its context. */
    interface DatabaseContexts<Service> {}
  }
}

/** Application-owned additions to the handler context.
 * @example type Registry = ApplicationContextRegistry;
 */
export type ApplicationContextRegistry = Relkit.ApplicationContextRegistry;

type RegisteredContext<
  Key extends PropertyKey,
  Fallback,
> = Key extends keyof Relkit.ApplicationContextRegistry
  ? Relkit.ApplicationContextRegistry[Key]
  : Fallback;

/**
 * `context.props` of an exported service (design D6, Labs): the validated props of the export, with
 * defaults applied. It is on the context only when the generated registry declares `props`, which it
 * does in a project with an `export.ts`. A handler's type cannot know which service it belongs to, so
 * every handler of such a project sees it; only an exported service's handlers receive a value.
 * @example const currency = context.props.currency;
 * @experimental
 */
export type ExportPropsContext = Relkit.ApplicationContextRegistry extends {
  readonly props: infer Props;
}
  ? { readonly props: Props }
  : {};

/** Session lookup available to a handler.
 * @example const session = await context.auth.getSession();
 */
export interface AuthContext<Session = unknown> {
  /** Looks up the current session.
   * @returns The session or null when unauthenticated.
   * @example const session = await context.auth.getSession();
   */
  readonly getSession: () => Promise<Session | null>;
}

/** Function dependency declarations accepted by `defineFunction`.
 * @example type Allowed = FunctionDependencyOptions<FunctionDependencies>;
 */
export type FunctionDependencyOptions<D extends FunctionDependencies> = D;

/** Clients of the earlier map form, keyed by local name, with the ambient registered values. */
interface MapClients<D extends FunctionDependencyMap> {
  readonly functions: FunctionClients<D["functions"]>;
  readonly tasks: TaskClients<D["tasks"]>;
  readonly jobs: JobClients<D["jobs"]>;
  readonly events: EventClients<D["events"]>;
  readonly channels: ChannelClients<D["channels"]>;
  readonly databases: DatabaseClients<D["databases"]>;
  readonly buckets: BucketClients<D["buckets"]>;
  readonly cache: CacheClients<D["cache"]>;
  readonly agents: AgentClients<D["agents"]>;
  /** Emails the handler sends (Labs). */
  readonly emails: EmailClients<D["emails"]>;
  /** PDFs the handler renders (Labs). */
  readonly pdfs: PdfClients<D["pdfs"]>;
  readonly database: RegisteredContext<"database", Readonly<Record<string, never>>>;
  readonly constants: RegisteredContext<"constants", Readonly<Record<string, never>>>;
  readonly prompts: RegisteredContext<"prompts", Readonly<Record<string, never>>>;
}

/** The default database, on the list form's context only when `databases` lists `"database"`. */
type ListDatabase<D> =
  "database" extends ListedNames<DeclaredList<D, "databases">>
    ? { readonly database: RegisteredContext<"database", Readonly<Record<string, never>>> }
    : {};

/** Invocation context before optional progress is added; its clients follow the form used (D3).
 * @example const env = context.env;
 */
export type FunctionContextBase<D extends FunctionDependencies = {}> = {
  readonly invocation: InvocationMetadata;
  readonly signal: AbortSignal;
  readonly env: ResolvedApplicationEnv;
  readonly log: PublicLogger;
  readonly time: PublicClock;
  readonly trace: PublicTrace;
  readonly auth: RegisteredContext<"auth", AuthContext>;
} & ExportPropsContext &
  (IsListForm<D> extends true
    ? ListClients<D> & ListDatabase<D>
    : MapClients<D extends FunctionDependencyMap ? D : {}>);

/** The repository methods a read function's context leaves out. */
type DatabaseWriteMethod =
  "insert" | "insertMany" | "update" | "updateMany" | "upsert" | "delete" | "deleteMany";

/**
 * A database context without its write methods, `transaction` and `query`: the context of a
 * function with `databaseAccess: "read"`.
 */
export type ReadOnlyDatabase<T> = {
  readonly [K in Exclude<keyof T, "transaction" | "query" | "withFilters">]: T[K] extends object
    ? Omit<T[K], DatabaseWriteMethod>
    : T[K];
} & ("withFilters" extends keyof T
  ? { withFilters(params: Readonly<Record<string, boolean | object>>): ReadOnlyDatabase<T> }
  : {});

/** The context of a read function: its databases are read-only. */
type ReadOnlyContext<C extends { readonly databases: unknown }> = Omit<
  C,
  "database" | "databases"
> &
  (C extends { readonly database: infer Db } ? { readonly database: ReadOnlyDatabase<Db> } : {}) & {
    readonly databases: {
      readonly [K in keyof C["databases"]]: ReadOnlyDatabase<C["databases"][K]>;
    };
  };

/** Handler context with declared resources and optional progress.
 * @example const run = async (_input: unknown, context: FunctionContext) => context.time.now();
 */
export type FunctionContext<
  D extends FunctionDependencies = {},
  Progress = never,
  Access extends "read" | "write" = "write",
> = (Access extends "read" ? ReadOnlyContext<FunctionContextBase<D>> : FunctionContextBase<D>) &
  ([Progress] extends [never]
    ? {}
    : { readonly progress: import("../invocation/index.js").ProgressEmitter<Progress> });
