import type {
  DatabaseClients,
  EventClients,
  FunctionClients,
  JobClients,
  TaskClients,
} from "./clients.types.js";
import type { AccessPrincipalSource, AccessResolver, AccessSession } from "../contracts/index.js";
import type { HandleById, HandleKeyedKind, HandleNested } from "./dependency-names.types.js";
import type {
  ServiceEvents,
  ServiceFunctions,
  ServiceJobs,
  ServiceTasks,
} from "../services/index.js";

declare global {
  namespace Relkit {
    /** Generated: the application's services keyed by service ID. */
    interface HandleServices {}
    /** Generated: database services keyed by service ID. */
    interface HandleDatabases {}
    /** Generated: caches keyed by cache ID, each key `@deprecated` for its nested path. */
    interface HandleCaches {}
    /** Generated: buckets keyed by bucket ID, each key `@deprecated` for its nested path. */
    interface HandleBuckets {}
    /** Generated: channels keyed by channel ID, each key `@deprecated` for its nested path. */
    interface HandleChannels {}
    /** Generated: agents keyed by agent ID, each key `@deprecated` for its nested path. */
    interface HandleAgents {}
    /**
     * Generated: each kind's descriptors keyed by name, such as `orders.createOrder`, and the
     * functions a service makes public. Empty until `relkit check` writes the registry.
     */
    namespace Names {
      interface Agents {}
      interface Buckets {}
      interface Caches {}
      interface Channels {}
      interface Constants {}
      interface Databases {}
      interface Emails {}
      interface Errors {}
      interface Events {}
      interface Functions {}
      /** Hooks of exported services by name (Labs). */
      interface Hooks {}
      interface Jobs {}
      interface Middleware {}
      /** Notifications by name (Labs). */
      interface Notifications {}
      interface Pdfs {}
      interface Prompts {}
      interface Services {}
      /** What each list-form service lists, by kind, as names only, so reading it never reads a descriptor type. */
      interface Listed {}
      interface Tasks {}
      interface Tools {}
      interface Transforms {}
      interface PublicFunctions {}
    }
  }
}

type PerService<Map> = {
  readonly [Service in keyof Relkit.HandleServices & string]: Map extends "functions"
    ? FunctionClients<ServiceFunctions<Relkit.HandleServices[Service]>>
    : Map extends "events"
      ? EventClients<ServiceEvents<Relkit.HandleServices[Service]>>
      : Map extends "tasks"
        ? TaskClients<ServiceTasks<Relkit.HandleServices[Service]>>
        : JobClients<ServiceJobs<Relkit.HandleServices[Service]>>;
};

/** A kind nested by service and name, with the earlier keys by stored ID beside it. */
type Keyed<M, K extends HandleKeyedKind> = HandleById<M, K> & HandleNested<K>;

type DefaultDatabase = Relkit.ApplicationContextRegistry extends {
  readonly database: infer Database;
}
  ? Database
  : Readonly<Record<string, never>>;

/** Typed clients for an application, for code that runs outside function handlers.
 * Every kind is grouped by service and name, such as `relkit.cache.orders.prices`. Caches, buckets,
 * channels and agents are also keyed by stored ID, the earlier form, which is deprecated.
 * @example const order = await getRelkit().functions.orders.getOrder({ orderId });
 */
export interface RelkitHandle {
  readonly functions: PerService<"functions">;
  readonly events: PerService<"events">;
  readonly tasks: PerService<"tasks">;
  readonly jobs: PerService<"jobs">;
  readonly database: DefaultDatabase;
  readonly databases: DatabaseClients<Relkit.HandleDatabases>;
  readonly cache: Keyed<Relkit.HandleCaches, "cache">;
  readonly buckets: Keyed<Relkit.HandleBuckets, "buckets">;
  readonly channels: Keyed<Relkit.HandleChannels, "channels">;
  readonly agents: Keyed<Relkit.HandleAgents, "agents">;
  /** Returns a handle whose function calls run as the session's user instead of `system`, so
   * that user's roles and permissions decide every access rule.
   * @param session - A session, such as one from `auth.api.getSession`.
   * @returns A handle bound to that user.
   * @example await relkit.as(session).functions.orders.refundOrder({ orderId });
   */
  readonly as: (session: AccessSession) => RelkitHandle;
}

/** Options for one call through the handle. */
export interface RuntimeHandleCallOptions {
  /** Caller access rules decide about; omitted for `system`. */
  readonly principal?: AccessPrincipalSource;
}

/** Calls one function of the running application on behalf of the handle. */
export type RuntimeHandleInvoke = (
  functionId: string,
  input: unknown,
  options?: RuntimeHandleCallOptions,
) => Promise<unknown>;

/** What a host supplies to build an application's runtime handle. */
export interface RuntimeHandleOptions {
  /** Service descriptors keyed by service ID; their members name the handle's clients. */
  readonly services: Readonly<Record<string, unknown>>;
  /** Calls a function by ID with the application's validation, policies and telemetry. */
  readonly invoke: RuntimeHandleInvoke;
  /** Functions, events, tasks and jobs keyed by stored ID, for the names a list service lists. */
  readonly named?: Partial<
    Readonly<Record<"functions" | "events" | "tasks" | "jobs", Readonly<Record<string, unknown>>>>
  >;
  /** Descriptors keyed by ID for clients that are not service members. */
  readonly descriptors?: Partial<
    Readonly<Record<"cache" | "buckets" | "channels" | "agents", Readonly<Record<string, unknown>>>>
  >;
  /** Provider clients keyed by dependency category and descriptor ID. */
  readonly sources?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly database?: unknown;
  readonly databases?: Readonly<Record<string, unknown>>;
  /** Reads roles and permissions for `relkit.as(session)`, such as from Better Auth organizations. */
  readonly resolveAccess?: AccessResolver;
}
