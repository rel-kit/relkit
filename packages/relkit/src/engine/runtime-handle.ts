/** Builds the runtime handle: an application's typed clients for code outside function handlers. */
import {
  nameOfStoredId,
  sessionPrincipalSource,
  type AccessPrincipalSource,
} from "../contracts/index.js";
import { getDescriptorIdentity } from "../invocation/index.js";
import { serviceMemberEntries, type ServiceDescriptorAny } from "../services/index.js";
import { buildDependencyClients, type DependencyDeclarations } from "./dependencies.js";
import { registerHandleOptions, withNestedNames } from "./handle-clients.js";
import type { RelkitHandle, RuntimeHandleOptions } from "../functions/runtime-handle.types.js";
export type * from "../functions/runtime-handle.types.js";
export { declaredClients } from "./handle-clients.js";
export {
  ApplicationNotRunningError,
  getRelkit,
  runWithRelkit,
} from "../functions/runtime-handle.js";

/** Owner ID recorded on edges and spans of calls made through a handle. */
export const RUNTIME_HANDLE_OWNER = "relkit.handle";

/** Builds an application's handle from its services, descriptors and provider clients.
 * @param options - Services, invoker, descriptors, provider clients and databases.
 * @returns A frozen handle.
 * @example const handle = createRuntimeHandle({ services, invoke });
 */
export function createRuntimeHandle(options: RuntimeHandleOptions): RelkitHandle {
  const handle = buildHandle(options, undefined);
  registerHandleOptions(handle, options);
  return handle;
}

/** Builds a handle whose calls run as `principal`, or as `system` when it is undefined. */
function buildHandle(
  base: RuntimeHandleOptions,
  principal: AccessPrincipalSource | undefined,
): RelkitHandle {
  const call = principal === undefined ? undefined : { principal };
  const options: RuntimeHandleOptions = {
    ...base,
    invoke: (functionId, input) => base.invoke(functionId, input, call),
  };
  const functions: Record<string, unknown> = {};
  const events: Record<string, unknown> = {};
  const tasks: Record<string, unknown> = {};
  const jobs: Record<string, unknown> = {};
  for (const [serviceId, service] of Object.entries(options.services)) {
    const members = memberDeclarations(service, options.named);
    functions[serviceId] = Object.freeze(
      Object.fromEntries(
        Object.entries(members.functions).map(([name, target]) => [
          name,
          (input: unknown) =>
            options.invoke(
              typeof target === "string" ? target : getDescriptorIdentity(target as object),
              input,
            ),
        ]),
      ),
    );
    const clients = buildClients(options, {
      events: members.events,
      tasks: members.tasks,
      jobs: members.jobs,
    });
    events[serviceId] = clients.events;
    tasks[serviceId] = clients.tasks;
    jobs[serviceId] = clients.jobs;
  }
  const keyed = buildClients(options, {
    cache: options.descriptors?.cache ?? {},
    buckets: options.descriptors?.buckets ?? {},
    channels: options.descriptors?.channels ?? {},
    agents: options.descriptors?.agents ?? {},
  });
  return Object.freeze({
    functions: Object.freeze(functions),
    events: Object.freeze(events),
    tasks: Object.freeze(tasks),
    jobs: Object.freeze(jobs),
    database: options.database ?? Object.freeze({}),
    databases: Object.freeze({ ...options.databases }),
    cache: withNestedNames("cache", keyed.cache),
    buckets: withNestedNames("buckets", keyed.buckets),
    channels: withNestedNames("channels", keyed.channels),
    agents: withNestedNames("agents", keyed.agents),
    as: (session: unknown) =>
      buildHandle(
        base,
        sessionPrincipalSource(() => Promise.resolve(session), base.resolveAccess),
      ),
  }) as unknown as RelkitHandle;
}

/** Builds guarded clients for one set of declarations. */
function buildClients(options: RuntimeHandleOptions, dependencies: Record<string, unknown>) {
  return buildDependencyClients({
    ownerId: RUNTIME_HANDLE_OWNER,
    dependencies: dependencies as DependencyDeclarations,
    ...(options.sources === undefined ? {} : { sources: options.sources }),
    invokeFunction: (request) => options.invoke(request.functionId, request.input),
  });
}

type Kind = "functions" | "events" | "tasks" | "jobs";

/** Splits a service's public members by kind: a map's by key, a list's by the word of each name. */
function memberDeclarations(service: unknown, named: RuntimeHandleOptions["named"]) {
  const byKind: Record<Kind, Record<string, unknown>> = {
    functions: {},
    events: {},
    tasks: {},
    jobs: {},
  };
  const kinds: Readonly<Record<string, Kind>> = {
    function: "functions",
    event: "events",
    task: "tasks",
    job: "jobs",
  };
  for (const [name, member] of serviceMemberEntries(service as ServiceDescriptorAny)) {
    const kind = (member as { readonly ref?: { readonly kind?: string } } | undefined)?.ref?.kind;
    const target = kind === undefined ? undefined : kinds[kind];
    if (
      target === "functions" &&
      (member as { invocationMode?: string }).invocationMode === "event-only"
    )
      continue;
    if (target !== undefined) byKind[target][name] = member;
  }
  for (const kind of Object.values(kinds)) {
    const list = (service as Partial<Record<Kind, unknown>>)[kind];
    if (!Array.isArray(list)) continue;
    // A listed name is the camelCase form of a stored ID, such as `orders.export-orders`.
    const byName = new Map(
      Object.entries(named?.[kind] ?? {}).map(([id, descriptor]) => [
        nameOfStoredId(id),
        [id, descriptor] as const,
      ]),
    );
    for (const name of list) {
      const found = typeof name === "string" ? byName.get(name) : undefined;
      if (found === undefined) continue;
      const word = name.slice(name.lastIndexOf(".") + 1);
      byKind[kind][word] = kind === "functions" ? found[0] : found[1];
    }
  }
  return byKind;
}
