/**
 * The clients middleware and raw routes declare in `dependencies` (design D9). They are built from the
 * handle `getRelkit()` reads, so they reach the running application only, and every call runs as
 * `system`, as a call through the handle does. Names resolve and clients are built as for a function's
 * list form (design D3): `resolveLists`, `buildDependencyClients`, then nested by service. Only the
 * declared kinds are present. The clients of one declaration are built once per handle. The handle's
 * own caches, buckets, channels and agents are nested by service and name here too (design D13).
 */
import { nameOfStoredId } from "../contracts/index.js";
import { getRelkit } from "../functions/runtime-handle.js";
import type { RelkitHandle, RuntimeHandleOptions } from "../functions/runtime-handle.types.js";
import { buildDependencyClients } from "./dependencies.js";
import { guardedMap } from "./dependency-clients-guard.js";
import type { DependencyCategory } from "./dependencies.types.js";
import { boundDatabaseOf } from "../services/import-bindings.js";
import { flattenSources, nestClients, resolveLists } from "./list-dependencies.js";
import { nestHooks } from "./list-values.js";

const optionsOf = new WeakMap<RelkitHandle, RuntimeHandleOptions>();
const built = new WeakMap<RelkitHandle, WeakMap<object, Readonly<Record<string, unknown>>>>();

/**
 * Records what a handle was built from, so declared clients can be built from it later.
 * @param handle - A handle `createRuntimeHandle` built.
 * @param options - The options it was built from.
 */
export function registerHandleOptions(handle: RelkitHandle, options: RuntimeHandleOptions): void {
  optionsOf.set(handle, options);
}

/**
 * The declared clients of middleware or a raw route, from the application this code runs in.
 * @param ownerId - Stored ID of the middleware or route, for edges and spans.
 * @param dependencies - The frozen declared lists of its descriptor.
 * @returns The clients by kind, nested by service, then word.
 * @throws ApplicationNotRunningError outside a running application.
 * @throws DependencyNotConfiguredError for a whole service that gives nothing.
 * @example const relkit = declaredClients("order-auth", descriptor.dependencies);
 */
export function declaredClients(
  ownerId: string,
  dependencies: Readonly<Record<string, readonly string[]>>,
): Readonly<Record<string, unknown>> {
  const handle = getRelkit();
  const options = optionsOf.get(handle);
  if (options === undefined)
    throw new TypeError("The running application's handle cannot build declared clients.");
  const cache = built.get(handle) ?? new WeakMap<object, Readonly<Record<string, unknown>>>();
  built.set(handle, cache);
  const cached = cache.get(dependencies);
  if (cached !== undefined) return cached;
  const clients = buildClients(ownerId, dependencies, options);
  cache.set(dependencies, clients);
  return clients;
}

/** Resolves the names and builds the clients, calling as `system`. */
function buildClients(
  ownerId: string,
  dependencies: Readonly<Record<string, readonly string[]>>,
  options: RuntimeHandleOptions,
): Readonly<Record<string, unknown>> {
  // Middleware and raw routes are outside every service: no owner gives them a service of their own.
  const lists = resolveLists(dependencies);
  const sources = flattenSources(options.sources, lists.declarations) ?? {};
  const maps = buildDependencyClients({
    ownerId,
    dependencies: lists.declarations,
    sources: { ...sources, databases: options.databases ?? {} },
    invokeFunction: (request) => options.invoke(request.functionId, request.input),
  });
  const nested = nestClients(maps, lists.declarations);
  return Object.freeze({
    ...Object.fromEntries(Object.keys(dependencies).map((kind) => [kind, nested[kind]])),
    ...(lists.database
      ? {
          database: boundDatabaseOf(options, { id: ownerId, dependencies }) ?? Object.freeze({}),
        }
      : {}),
    // Hooks are no descriptors, so the maps above leave them out (design D7, Labs).
    ...(lists.hooks.length === 0 ? {} : { hooks: nestHooks(lists.hooks, options.sources) }),
  });
}

/**
 * A handle's clients of one kind keyed by stored ID, with the same clients also nested by service and
 * name (design D13): `orders.order-support` is at `["orders.order-support"]` and at
 * `orders.orderSupport`. The ID keys stay for code written before. Two IDs that give one name
 * (`RELKIT_NAME_COLLISION`, a warning at check) are not nested, as neither is in `Relkit.Names`; both
 * stay reachable by ID. Nor is a service spelled as another ID key (`orders` beside `orders.prices`):
 * check warns, both stay out of `Relkit.Names`, and both stay reachable by ID.
 * @param category - The kind, for the error an unknown key throws.
 * @param clients - Guarded clients keyed by stored ID.
 * @returns One guarded map holding both forms; each service is guarded too.
 */
export function withNestedNames(
  category: DependencyCategory,
  clients: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const idsByName = new Map<string, string[]>();
  for (const id of Object.keys(clients)) {
    const name = nameOfStoredId(id);
    if (name.indexOf(".") > 0) idsByName.set(name, [...(idsByName.get(name) ?? []), id]);
  }
  const services: Record<string, Record<string, unknown>> = {};
  for (const [name, ids] of idsByName) {
    const dot = name.indexOf(".");
    const service = name.slice(0, dot);
    if (ids.length === 1 && !Object.hasOwn(clients, service))
      (services[service] ??= {})[name.slice(dot + 1)] = clients[ids[0]!];
  }
  const nested = Object.entries(services).map(([service, map]) => [
    service,
    guardedMap(category, map),
  ]);
  return guardedMap(category, { ...clients, ...Object.fromEntries(nested) });
}
