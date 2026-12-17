import type { DescriptorBase, DescriptorMetadata } from "../contracts/index.js";
import type { EventDescriptorAny } from "../events/index.js";
import type { FunctionRefAny } from "../functions/index.js";
import type { JobDescriptorAny, TaskDescriptorAny } from "../jobs/index.js";
import type { OwnedMiddlewareName } from "../routes/owned-middleware.types.js";

/** Named function members on a service.
 * @example type Functions = ServiceFunctionMap;
 */
export type ServiceFunctionMap = Readonly<Record<string, FunctionRefAny>>;
/** Named event members on a service.
 * @example type Events = ServiceEventMap;
 */
export type ServiceEventMap = Readonly<Record<string, EventDescriptorAny>>;
/** Named task members on a service.
 * @example type Tasks = ServiceTaskMap;
 */
export type ServiceTaskMap = Readonly<Record<string, TaskDescriptorAny>>;
/** Named job members on a service.
 * @example type Jobs = ServiceJobMap;
 */
export type ServiceJobMap = Readonly<Record<string, JobDescriptorAny>>;

declare const serviceTypes: unique symbol;

type PublicMembers<
  Functions extends ServiceFunctionMap,
  Events extends ServiceEventMap,
  Tasks extends ServiceTaskMap,
  Jobs extends ServiceJobMap,
> = Readonly<Functions & Events & Tasks & Jobs>;

type ServiceTypeMembers<
  Functions extends ServiceFunctionMap,
  Events extends ServiceEventMap,
  Tasks extends ServiceTaskMap,
  Jobs extends ServiceJobMap,
> = {
  readonly functions: Functions;
  readonly events: Events;
  readonly tasks: Tasks;
  readonly jobs: Jobs;
};

/** Frozen service descriptor with identity-preserving public members.
 * @example type Orders = ServiceDescriptor<"orders", { lookup: typeof lookup }>;
 */
export type ServiceDescriptor<
  Id extends string,
  Functions extends ServiceFunctionMap = Readonly<Record<never, never>>,
  Events extends ServiceEventMap = Readonly<Record<never, never>>,
  Tasks extends ServiceTaskMap = Readonly<Record<never, never>>,
  Jobs extends ServiceJobMap = Readonly<Record<never, never>>,
> = DescriptorBase<"service", Id> &
  PublicMembers<Functions, Events, Tasks, Jobs> & {
    readonly [serviceTypes]: ServiceTypeMembers<Functions, Events, Tasks, Jobs>;
  };

/** Service descriptor with an unspecified ID and member set.
 * @example function inspect(service: ServiceDescriptorAny) { return service.id; }
 */
export type ServiceDescriptorAny = DescriptorBase<"service", string>;

/** Extracts the function members recorded in a service type.
 * @example type Functions = ServiceFunctions<typeof orders>;
 */
export type ServiceFunctions<Service> = Service extends {
  readonly [serviceTypes]: { readonly functions: infer Functions };
}
  ? Functions
  : never;

/** Extracts the event members recorded in a service type.
 * @example type Events = ServiceEvents<typeof orders>;
 */
export type ServiceEvents<Service> = Service extends {
  readonly [serviceTypes]: { readonly events: infer Events };
}
  ? Events
  : never;

/** Extracts the task members recorded in a service type.
 * @example type Tasks = ServiceTasks<typeof orders>;
 */
export type ServiceTasks<Service> = Service extends {
  readonly [serviceTypes]: { readonly tasks: infer Tasks };
}
  ? Tasks
  : never;

/** Extracts the job members recorded in a service type.
 * @example type Jobs = ServiceJobs<typeof orders>;
 */
export type ServiceJobs<Service> = Service extends {
  readonly [serviceTypes]: { readonly jobs: infer Jobs };
}
  ? Jobs
  : never;

/** Metadata and optional descriptor members accepted by defineService.
 * @example const options: DefineServiceOptions<"orders"> = { id: "orders" };
 */
export interface DefineServiceOptions<
  Id extends string,
  Functions extends ServiceFunctionMap = Readonly<Record<never, never>>,
  Events extends ServiceEventMap = Readonly<Record<never, never>>,
  Tasks extends ServiceTaskMap = Readonly<Record<never, never>>,
  Jobs extends ServiceJobMap = Readonly<Record<never, never>>,
> extends DescriptorMetadata {
  /** Name of the service; inferred from its directory, and must equal it when set. */
  readonly id?: Id;
  /** Functions that routes and other services may use, by public member name. */
  readonly functions?: Functions;
  /** Events the service makes public, by member name. */
  readonly events?: Events;
  /** Tasks the service makes public, by member name. */
  readonly tasks?: Tasks;
  /** Jobs the service makes public, by member name. */
  readonly jobs?: Jobs;
}

/** The names of one kind, or any string before `relkit check` first writes the registry. */
type NameOf<Registry> = [keyof Registry] extends [never] ? string : Extract<keyof Registry, string>;

/** The word of a name: `"orders.exportOrders"` gives `"exportOrders"`. */
type WordOf<Name extends string> = Name extends `${string}.${infer Rest}` ? WordOf<Rest> : Name;

/** The descriptors a list names, keyed by word, as a map would key them. */
type Listed<Names extends readonly string[], Registry, Member> = {
  readonly [Name in Names[number] as WordOf<Name>]: Name extends keyof Registry
    ? Extract<Registry[Name], Member>
    : never;
};

/** Options of a service whose members are name lists (design D7).
 * @example const options: DefineServiceListOptions<"orders"> = { functions: ["orders.createOrder"] };
 */
export interface DefineServiceListOptions<
  Id extends string,
  Functions extends readonly NameOf<Relkit.Names.Functions>[] = readonly [],
  Events extends readonly NameOf<Relkit.Names.Events>[] = readonly [],
  Tasks extends readonly NameOf<Relkit.Names.Tasks>[] = readonly [],
  Jobs extends readonly NameOf<Relkit.Names.Jobs>[] = readonly [],
> extends DescriptorMetadata {
  /** Name of the service; inferred from its directory, and must equal it when set. */
  readonly id?: Id;
  /** The functions routes and other services may use, by name. */
  readonly functions?: Functions;
  /** The events the service makes public, by name. */
  readonly events?: Events;
  /** The tasks the service makes public, by name. */
  readonly tasks?: Tasks;
  /** The jobs the service makes public, by name. */
  readonly jobs?: Jobs;
  /** The middleware the service owns in its `middleware/` folder, by name (design D16). Each runs
   * only where a file in `src/routes/middleware/` mounts it by name.
   * @experimental
   */
  readonly middleware?: readonly OwnedMiddlewareName[];
}

/** A service whose members are name lists: it carries the lists and exposes no members, and its
 * type records the listed descriptors by word for the runtime handle.
 * @example type Orders = ListServiceDescriptor<"orders", readonly ["orders.createOrder"]>;
 */
export type ListServiceDescriptor<
  Id extends string,
  Functions extends readonly string[] = readonly [],
  Events extends readonly string[] = readonly [],
  Tasks extends readonly string[] = readonly [],
  Jobs extends readonly string[] = readonly [],
> = DescriptorBase<"service", Id> & {
  readonly functions?: Functions;
  readonly events?: Events;
  readonly tasks?: Tasks;
  readonly jobs?: Jobs;
  /** The middleware the service owns, by name (Labs). */
  readonly middleware?: readonly string[];
  readonly [serviceTypes]: {
    readonly functions: Listed<Functions, Relkit.Names.Functions, FunctionRefAny>;
    readonly events: Listed<Events, Relkit.Names.Events, EventDescriptorAny>;
    readonly tasks: Listed<Tasks, Relkit.Names.Tasks, TaskDescriptorAny>;
    readonly jobs: Listed<Jobs, Relkit.Names.Jobs, JobDescriptorAny>;
  };
};

/** Generic synchronous service factory preserving member inference.
 * @param options - Service metadata and named members.
 * @returns A frozen identity-preserving descriptor.
 * @throws TypeError for malformed local input, or the original identity/ID error.
 * @example const orders = defineService({ id: "orders", functions: { lookup } });
 */
export interface DefineService {
  /** A service whose members are name lists; it exposes no members of its own. */
  <
    const Id extends string,
    const Functions extends readonly NameOf<Relkit.Names.Functions>[] = readonly [],
    const Events extends readonly NameOf<Relkit.Names.Events>[] = readonly [],
    const Tasks extends readonly NameOf<Relkit.Names.Tasks>[] = readonly [],
    const Jobs extends readonly NameOf<Relkit.Names.Jobs>[] = readonly [],
  >(
    options: DefineServiceListOptions<Id, Functions, Events, Tasks, Jobs>,
  ): ListServiceDescriptor<Id, Functions, Events, Tasks, Jobs>;
  <
    const Id extends string,
    const Functions extends ServiceFunctionMap = Readonly<Record<never, never>>,
    const Events extends ServiceEventMap = Readonly<Record<never, never>>,
    const Tasks extends ServiceTaskMap = Readonly<Record<never, never>>,
    const Jobs extends ServiceJobMap = Readonly<Record<never, never>>,
  >(
    options: DefineServiceOptions<Id, Functions, Events, Tasks, Jobs>,
  ): ServiceDescriptor<Id, Functions, Events, Tasks, Jobs>;
}
