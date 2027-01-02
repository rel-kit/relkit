/** The values of the list form of `dependencies`: the constants, prompts and hooks a list names. */
import type { DependencyCategory } from "./dependencies.types.js";
import { exportHookClient } from "../services/export-runtime.js";
import { getDescriptorIdentity } from "../invocation/identity.js";
import { scopedConstantsOf } from "../invocation/scoped-constants.js";
import { guardedMap } from "./dependency-clients-guard.js";
import type { ResolvedLists } from "./list-dependencies.js";

/**
 * The named constants and prompts, nested by service: a constants descriptor gives its own values,
 * whatever keys other descriptors have; a prompt gives its value.
 * @param resolved - The resolved lists.
 * @param constants - The application's resolved constants, or the ones a test passes.
 * @returns `constants` and `prompts` keyed by service, then word.
 */
export function nestValues(
  resolved: ResolvedLists,
  constants: Readonly<Record<string, unknown>>,
): Readonly<Record<"constants" | "prompts", unknown>> {
  const named = resolved.values;
  return {
    constants: nestByService("constants", Object.keys(named.constants), (name) =>
      constantsOf(name, named.constants[name]!, constants),
    ),
    prompts: nestByService("prompts", Object.keys(named.prompts), (name) => {
      const descriptor = named.prompts[name] as { readonly value?: unknown };
      return descriptor.value;
    }),
  };
}

/** The values of one descriptor: what the resolver recorded, else what a test passes, nested or flat. */
function constantsOf(
  name: string,
  descriptor: object,
  constants: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const keys = Object.keys((descriptor as { readonly values?: object }).values ?? {});
  const dot = name.indexOf(".");
  const service = constants[name.slice(0, dot)];
  const source =
    scopedConstantsOf(constants, getDescriptorIdentity(descriptor)) ??
    asRecord(asRecord(service)?.[name.slice(dot + 1)]) ??
    constants;
  return Object.freeze(Object.fromEntries(keys.map((key) => [key, source[key]])));
}

/** The value as a record; undefined for anything but an object. */
function asRecord(value: unknown): Readonly<Record<string, unknown>> | undefined {
  return value !== null && typeof value === "object"
    ? (value as Readonly<Record<string, unknown>>)
    : undefined;
}

/**
 * The hook clients of the listed hooks, nested by service (design D7, Labs).
 * @param names - The listed hooks, by full name.
 * @param sources - Client sources by category; a test's `hooks` replace an implementation.
 * @returns `hooks` keyed by service, then word.
 */
export function nestHooks(
  names: readonly string[],
  sources: Readonly<Record<string, Readonly<Record<string, unknown>> | undefined>> | undefined,
): Readonly<Record<string, unknown>> {
  const given = sources?.["hooks"];
  return nestByService("hooks", names, (name) => {
    const [service = "", word = ""] = name.split(".");
    const byService = given?.[service] as Readonly<Record<string, unknown>> | undefined;
    return exportHookClient(name, given?.[name] ?? byService?.[word]);
  });
}

/**
 * Groups full names by service into guarded maps.
 * @param category - The listed kind, which a guard names when a handler reads another name.
 * @param names - The listed names, `<service>.<word>`.
 * @param valueOf - Gives the value of a name.
 * @returns The values keyed by service, then word.
 */
export function nestByService(
  category: string,
  names: readonly string[],
  valueOf: (name: string) => unknown,
): Readonly<Record<string, unknown>> {
  const services: Record<string, Record<string, unknown>> = {};
  for (const name of names) {
    const dot = name.indexOf(".");
    const service = name.slice(0, dot);
    (services[service] ??= {})[name.slice(dot + 1)] = valueOf(name);
  }
  const guard = (value: Record<string, unknown>) =>
    guardedMap(category as DependencyCategory, value);
  return guard(Object.fromEntries(Object.entries(services).map(([key, map]) => [key, guard(map)])));
}
