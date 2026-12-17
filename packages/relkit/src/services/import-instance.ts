/**
 * Instances of an export's members (design D7, D8, D9 and D19, Labs). An instance is the member
 * defined again by its own factory, with the options the factory kept: its `id` is the import's name
 * for it, every name the options store is rewritten through the import's name map (a descriptor
 * written in place of a name too), and every function that receives a context gets the package's
 * view of it. The hooks a member depends on become dependencies on the import's hook functions, and
 * the importer's access rule joins the member's own. The package's own descriptor is never bound.
 */
import type { AccessRule } from "../contracts/access.types.js";
import { keptDefinitionOf } from "../invocation/kept-definition.js";
import type { ExportMember } from "./export-members.js";
import { memberEntryKeyOf } from "./import-requirements.js";
import type { ImportNameMap } from "./import-state.types.js";

/** The option keys that store names of other descriptors, rewritten through the name map. */
const NAMED_KEYS = new Set([
  "dependencies",
  "errors",
  "task",
  "tools",
  "target",
  "event",
  "events",
]);

/** The options that are functions taking a context as their second argument. */
const CONTEXT_KEYS = new Set([
  "handler",
  "onBefore",
  "onAfter",
  "onStart",
  "onSuccess",
  "onFailure",
]);

/**
 * How an import makes its instances.
 * @experimental
 */
export interface InstancePlan {
  /** The import's name map. */
  readonly map: ImportNameMap;
  /** Each member descriptor of the export, by its name in the package. */
  readonly names: ReadonlyMap<object, string>;
  /** Gives a function the context it reads: the package's names inside. */
  readonly wrap: (context: unknown) => unknown;
  /** The importer's access rule for each public function word. */
  readonly access: Readonly<Record<string, AccessRule<never, unknown>>>;
  /** The options given to `importService`, which name entries by kind and label. */
  readonly options: Readonly<Record<string, unknown>>;
}

/**
 * Defines an instance of a member for an import.
 * @param member - The package's member.
 * @param plan - How the import makes its instances.
 * @returns The instance, named `<service>.<word>` with the import's service.
 * @throws TypeError when the member was not made by a factory that keeps its definition.
 * @experimental
 */
export function instantiateMember(member: ExportMember, plan: InstancePlan): object {
  const kept = keptDefinitionOf(member.descriptor);
  if (kept === undefined)
    throw new TypeError(
      `${member.name} cannot be imported: its ${member.kind} was not made by a RelKit define function.`,
    );
  const options = Object.fromEntries(
    Object.entries(kept.options).map(([key, value]) => [
      key,
      instanceOption(key, value, plan, contextArgumentOf(member.kind)),
    ]),
  );
  const name = String(renamed(member.name, plan.map, plan.names));

  options["id"] = name;
  if (member.kind === "agent") withAgentEntry(options, kept.options, plan.options);
  else withEntry(options, memberEntryKeyOf(member.kind, kept.options), kept.options, plan.options);
  if (isRecord(options["dependencies"]))
    options["dependencies"] = withHookFunctions(options["dependencies"]);
  const rule = plan.access[name.slice(name.indexOf(".") + 1)];
  if (member.kind === "function" && rule !== undefined)
    options["access"] = joinedAccess(kept.options["access"], rule);
  return kept.define(options as never);
}

/**
 * Sets the entry of an instance: the import's entry for the kind or the label; without one the
 * application's single or `default` entry serves it, never the package's own label.
 */
function withEntry(
  options: Record<string, unknown>,
  key: string | undefined,
  authored: Readonly<Record<string, unknown>>,
  given: Readonly<Record<string, unknown>>,
): void {
  if (key === undefined) return;
  const entry = entryOf(given[key], authored["connection"]);
  if (entry === undefined) delete options["connection"];
  else options["connection"] = entry;
}

/**
 * Sets an agent's model entry. A model name, beside `connection` or in the earlier `entry:model`
 * selector, belongs to the package's provider, so the instance keeps none: it runs on the import's
 * `model` entry, else on the application's single or `default` entry, with that entry's model. An
 * agent whose adapter holds its own model names no entry and is left as it is.
 */
function withAgentEntry(
  options: Record<string, unknown>,
  authored: Readonly<Record<string, unknown>>,
  given: Readonly<Record<string, unknown>>,
): void {
  const runtime = authored["runtime"] as { readonly options?: { readonly model?: unknown } };
  if (runtime?.options?.model !== undefined) return;
  const selector = authored["model"];
  const label =
    authored["connection"] ?? (typeof selector === "string" ? selector.split(":")[0] : undefined);
  delete options["model"];
  const entry = entryOf(given["model"], label);
  if (entry === undefined) delete options["connection"];
  else options["connection"] = entry;
}

/** The entry the import names for a member: one for its kind, or one for its label (design D11). */
function entryOf(given: unknown, connection: unknown): string | undefined {
  if (typeof given === "string") return given;
  if (!isRecord(given)) return undefined;
  const entry = given[typeof connection === "string" ? connection : "default"];
  return typeof entry === "string" ? entry : undefined;
}

/** Where a handler of the kind reads its context: middleware is `(context, next, relkit)`. */
function contextArgumentOf(kind: string): number {
  return kind === "middleware" ? 2 : 1;
}

/** One option of an instance: names rewritten, a context function wrapped at argument `at`. */
function instanceOption(key: string, value: unknown, plan: InstancePlan, at: number): unknown {
  if (NAMED_KEYS.has(key)) return renamed(value, plan.map, plan.names);
  if (CONTEXT_KEYS.has(key) && typeof value === "function") return withView(value, plan.wrap, at);
  // A channel's presence and a channel's or agent's client guard read a context too.
  if (key === "presence" && isRecord(value) && typeof value["resolve"] === "function")
    return { ...value, resolve: withView(value["resolve"], plan.wrap) };
  if (key === "client" && isRecord(value) && typeof value["authorize"] === "function")
    return { ...value, authorize: withView(value["authorize"], plan.wrap) };
  return value;
}

/** A function whose argument at `at`, the context, is wrapped; the second by default. */
function withView(
  fn: unknown,
  wrap: (context: unknown) => unknown,
  at = 1,
): (...args: unknown[]) => unknown {
  const call = fn as (...values: unknown[]) => unknown;
  return function imported(this: unknown, ...args: unknown[]) {
    return call.apply(
      this,
      args.map((value, index) => (index === at ? wrap(value) : value)),
    );
  };
}

/** The hooks a member uses become functions it depends on; their clients become `context.hooks`. */
function withHookFunctions(
  dependencies: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const { hooks, ...rest } = dependencies;
  if (!Array.isArray(hooks) || hooks.length === 0) return rest;
  const functions = Array.isArray(rest["functions"]) ? (rest["functions"] as unknown[]) : [];
  return { ...rest, functions: [...functions, ...hooks] };
}

/** The importer's rule, with the package's own `allow` kept: both must pass. */
function joinedAccess(own: unknown, rule: AccessRule<never, unknown>): AccessRule<never, unknown> {
  type Allow = NonNullable<AccessRule<never, unknown>["allow"]>;
  const ownAllow =
    isRecord(own) && typeof own["allow"] === "function" ? (own["allow"] as Allow) : undefined;
  if (ownAllow === undefined) return rule;
  const importerAllow = rule.allow;
  if (importerAllow === undefined) return { ...rule, allow: ownAllow };
  const allow: Allow = async (request) =>
    (await ownAllow(request)) === true && (await importerAllow(request)) === true;
  return { ...rule, allow };
}

/**
 * Rewrites the names a value stores: a string that is a mapped service or one of its names, a member
 * descriptor of the export written in place of its name, in plain lists and records; other
 * descriptors, schemas and functions are kept as they are.
 * @param value - An option value.
 * @param map - The import's name map.
 * @param names - Each member descriptor of the export, by its name in the package.
 * @returns The value with each name of the package's services under the application's.
 * @experimental
 */
export function renamed(
  value: unknown,
  map: ImportNameMap,
  names: ReadonlyMap<object, string> = new Map(),
): unknown {
  if (typeof value === "string") return renamedName(value, map);
  if (Array.isArray(value)) return value.map((entry) => renamed(entry, map, names));
  if (
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    names.has(value)
  )
    return renamedName(names.get(value) ?? "", map);
  if (!isPlainRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, renamed(entry, map, names)]),
  );
}

/** A name with its service mapped; others are kept. */
function renamedName(value: string, map: ImportNameMap): string {
  const dot = value.indexOf(".");
  if (dot === -1) return map.get(value) ?? value;
  const service = map.get(value.slice(0, dot));
  return service === undefined ? value : `${service}${value.slice(dot)}`;
}

/** A record of any kind. */
function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** A record written as an object literal, not a descriptor or a schema. */
function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  if (prototype !== Object.prototype && prototype !== null) return false;
  const record = value as Readonly<Record<string, unknown>>;
  return typeof record["kind"] !== "string" && record["~standard"] === undefined;
}

/**
 * Orders two strings by code unit, the same in every locale.
 * @param a - One string.
 * @param b - The other.
 * @returns Negative, zero or positive.
 * @experimental
 */
export function byCodeUnit(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
