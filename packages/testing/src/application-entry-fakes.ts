/**
 * The fakes of a test application by configuration key and entry (design D16). Under
 * `fakes: "all"` every binding gets its capability's fake, and a binding whose capability has none
 * (a model) fails the start unless the test replaces its entry. After the registry starts, each
 * entry that got a fake or a replacement is exposed at `app.fakes.<key>.<entry>`, with the category
 * under `providers` as the configuration writes it.
 */
import type { ProviderRegistry } from "relkit/engine";
import type { GraphNode, ProviderBindingNode } from "relkit/graph";
import { entryTargets } from "./application-entry-replacements.js";
import { hasStandIn } from "./provider-stand-ins.js";
import type { TestProviderReplacements } from "./provider-replacements.types.js";
import type { TestFakes } from "./fakes.types.js";
import type {
  TestApplicationFakes,
  TestEntryFakes,
  TestEntryTarget,
} from "./application-entry-replacements.types.js";

type Entries = Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;

/** The capabilities whose bindings get a fake under `fakes: "all"`, beside those with a stand-in. */
const FAKED = new Set(["bucket", "cache", "event", "job", "realtime", "agent-state"]);

/**
 * Fails the start for a binding that has no fake and no replacement.
 * @param entries - The descriptor's entries.
 * @param nodes - The compiled graph nodes.
 * @param replacements - Every replacement by capability and profile.
 * @throws Error naming the entry and the `replace` path that would give it a fake.
 */
export function assertEntriesFaked(
  entries: Entries,
  nodes: readonly GraphNode[],
  replacements: TestProviderReplacements,
): void {
  for (const binding of bindings(nodes)) {
    if (hasTestFake(binding.capability)) continue;
    if (replacements[binding.capability]?.[binding.profile] !== undefined) continue;
    const path = targetOf(entries, binding)?.path ?? `${binding.capability}.${binding.profile}`;
    throw new Error(`${path} has no test fake. Give it one with replace: ${replaceExample(path)}.`);
  }
}

/**
 * Collects the fake or replacement each entry got, from the started registry.
 * @param entries - The descriptor's entries.
 * @param nodes - The compiled graph nodes.
 * @param registry - The started provider registry, if the application has bindings.
 * @param faked - Whether a binding got a fake or a replacement.
 * @param replacements - The planned replacements, for a binding no feature requires.
 * @returns The fakes by configuration key and entry.
 */
export function collectEntryFakes(
  entries: Entries,
  nodes: readonly GraphNode[],
  registry: ProviderRegistry | undefined,
  faked: (capability: string, profile: string) => boolean,
  replacements: TestProviderReplacements,
): TestEntryFakes {
  const result: Record<string, Record<string, object>> = {
    database: {},
    cache: {},
    storage: {},
    providers: {},
  };
  if (registry === undefined) return freeze(result);
  const categories: Record<string, Record<string, object>> = {};
  const bound = new Set(
    bindings(nodes).map(({ capability, profile }) => `${capability}/${profile}`),
  );
  for (const target of entryTargets(entries)) {
    const capability = target.capabilities.find(
      (candidate) => bound.has(`${candidate}/${target.key}`) && faked(candidate, target.key),
    );
    if (capability === undefined) continue;
    // A binding no feature requires is not started; its replacement is what the test gave.
    const value = (registry.get(capability as never, target.key)?.value ??
      unwrap(replacements[capability as keyof TestProviderReplacements]?.[target.key])) as
      object | undefined;
    if (value === undefined) continue;
    const [store, category] = target.group.split(".");
    if (category === undefined) result[store!]![target.key] = value;
    else (categories[category] ??= {})[target.key] = value;
  }
  for (const [category, map] of Object.entries(categories))
    result.providers![category] = Object.freeze(map);
  return freeze(result);
}

/**
 * Tells whether `fakes: "all"` gives a capability a fake.
 * @param capability - A provider capability.
 * @returns True when the harness has a fake for it.
 */
export function hasTestFake(capability: string): boolean {
  return FAKED.has(capability) || hasStandIn(capability);
}

function unwrap(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  return Object.hasOwn(value, "provider")
    ? (value as { readonly provider: unknown }).provider
    : value;
}

function bindings(nodes: readonly GraphNode[]): readonly ProviderBindingNode[] {
  return nodes.filter((node): node is ProviderBindingNode => node.kind === "provider");
}

function targetOf(entries: Entries, binding: ProviderBindingNode): TestEntryTarget | undefined {
  return entryTargets(entries).find(
    (target) => target.key === binding.profile && target.capabilities.includes(binding.capability),
  );
}

function replaceExample(path: string): string {
  const parts = path.split(".");
  return parts.reduceRight((inner, part) => `{ ${part}: ${inner} }`, "fake");
}

function freeze(result: Record<string, Record<string, object>>): TestEntryFakes {
  for (const value of Object.values(result)) Object.freeze(value);
  return Object.freeze(result) as unknown as TestEntryFakes;
}

/**
 * Builds `app.fakes` from the runtime's fake sources and the entry fakes.
 * @param base - The runtime's fake sources.
 * @param entries - The fakes by configuration key and entry.
 * @returns The fakes; `cache` reads an entry first, then a cache ID as before.
 */
export function applicationFakes(base: TestFakes, entries: TestEntryFakes): TestApplicationFakes {
  const cache = new Proxy(Object.create(null) as Record<string, object>, {
    get: (_target, property) =>
      typeof property === "string" && Object.hasOwn(entries.cache, property)
        ? entries.cache[property]
        : Reflect.get(base.cache, property),
    has: (_target, property) => Object.hasOwn(entries.cache, property) || property in base.cache,
  });
  const providers: Record<string, object> = { ...base.providers };
  for (const [key, value] of Object.entries(entries.providers))
    providers[key] = isEntryGroup(key, base.providers) ? { ...providers[key], ...value } : value;
  return Object.freeze({
    ...base,
    database: entries.database,
    storage: entries.storage,
    cache: cache as TestFakes["cache"],
    providers: Object.freeze(providers),
  }) as TestApplicationFakes;
}

/** A category of entries merges with the earlier capability map of the same name (`email`, `push`). */
function isEntryGroup(key: string, earlier: TestProviderReplacements): boolean {
  return hasStandIn(key) && Reflect.get(earlier, key) !== undefined;
}
