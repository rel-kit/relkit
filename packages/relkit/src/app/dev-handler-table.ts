/**
 * Holds the serving generation of a generated server: its function handlers, and the resolver of
 * its constants and prompts. `relkit dev` replaces both at once without restarting the process.
 * The generated server reads `current` once for each invocation, so a request sees either the old
 * handlers with the old constants or the new ones with the new, never a mix. `swap` also replaces
 * the `functions` and `targets` entries of the executable manifest, which routes read, in the same
 * synchronous step. Holders that outlive a swap use the stable `registry`.
 */
import type {
  HandlerGeneration,
  HandlerTable,
  SwappableHandler,
  SwappableManifest,
  SwappableRegistry,
} from "./dev-handler-table.types.js";
export type {
  HandlerGeneration,
  HandlerTable,
  SwappableManifest,
} from "./dev-handler-table.types.js";

/**
 * Wraps the generation built at startup and the manifest whose entries routes resolve per request.
 * @param initial - Registry and context resolver of the startup manifest.
 * @param manifest - Executable manifest object the HTTP application reads targets from.
 * @returns The serving generation, the stable registry and the atomic swap operation.
 */
export function createHandlerTable(
  initial: HandlerGeneration,
  manifest: SwappableManifest,
): HandlerTable {
  let current = initial;
  let generation = 0;
  const registry: SwappableRegistry = {
    get graphHash() {
      return current.registry.graphHash;
    },
    get functionIds() {
      return current.registry.functionIds;
    },
    get handlers() {
      return current.registry.handlers;
    },
    get targets() {
      return current.registry.targets;
    },
    get size() {
      return current.registry.size;
    },
    get: (id) => current.registry.get(id),
    has: (id) => current.registry.has(id),
    keys: () => current.registry.keys(),
    values: () => current.registry.values(),
    entries: () => current.registry.entries(),
    forEach: (callback, thisArg) => {
      current.registry.forEach((handler: SwappableHandler, id: string) =>
        callback.call(thisArg, handler, id, registry),
      );
    },
    [Symbol.iterator]: () => current.registry.entries(),
  };
  return {
    registry,
    get current() {
      return current;
    },
    get generation() {
      return generation;
    },
    swap: (next, nextManifest) => {
      replaceEntries(manifest.functions, nextManifest.functions);
      replaceEntries(manifest.targets, nextManifest.targets);
      current = next;
      generation += 1;
    },
  };
}

/**
 * Replaces a manifest map's entries in place, so holders of the object see the new table.
 * @param target - Mutable map owned by the running server.
 * @param source - Entries of the new generation.
 */
function replaceEntries<Value>(
  target: Record<string, Value> | undefined,
  source: Readonly<Record<string, Value>> | undefined,
): void {
  if (target === undefined) return;
  for (const key of Object.keys(target)) if (source?.[key] === undefined) delete target[key];
  Object.assign(target, source ?? {});
}
