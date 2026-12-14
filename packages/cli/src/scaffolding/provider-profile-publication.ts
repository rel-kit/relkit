/** Publishes a validated `defineApp` entry after identity and reuse checks finish. */

import { Effect } from "effect";

import { PlanBuilder } from "./plan-builder.js";

import type { DiscoveredProfile } from "./project-discovery-types.js";

import {
  addFactoryObjectMember,
  addSourceImport,
  readFactoryObject,
  staticPropertyName,
} from "./source-edit.js";

import { ensureEnvironmentEffect } from "./provider-environment.js";
import type { ProviderDefinition } from "./provider-planning-definitions.js";
import type { ProviderCapability, EnsureProfileOptions } from "./provider-planning.types.js";
/**
 * Writes a new entry under its `defineApp` key, with its import and dependency, and lists the
 * variables it reads blank in `.env.example`. No `defineEnv` field and no `defaults` are written:
 * the entry `default`, or the only entry of a kind, serves features that name none.
 * @param builder - Per-request planning owner.
 * @param capability - Requested feature kind.
 * @param options - Explicit request options.
 * @param store - The `defineApp` key: `database`, `cache` or `storage`.
 * @param profiles - Existing entries that serve the kind.
 * @param name - The new entry key.
 * @param definition - The entry's source, imports and variables.
 * @returns Completion after the edits are planned.
 */
export const configureProviderProfile = Effect.fn("Scaffold.configureProviderProfile")(function* (
  builder: PlanBuilder,
  capability: ProviderCapability,
  options: EnsureProfileOptions,
  store: string,
  profiles: readonly DiscoveredProfile[],
  name: string,
  definition: ProviderDefinition,
) {
  for (const dependency of definition.dependencies) yield* builder.dependencyEffect(dependency);
  for (const declaration of definition.imports) {
    yield* builder.updateEffect("relkit.config.ts", (source) =>
      addSourceImport(source, "relkit.config.ts", declaration),
    );
  }
  for (const environment of definition.environment) {
    yield* ensureEnvironmentEffect(builder, environment.name, environment.definition);
  }
  for (const variable of definition.variables ?? [])
    yield* builder.envExampleEffect(
      name === "default" ? variable : `${prefix(name)}_${variable}`,
      "",
    );
  yield* builder.updateEffect("relkit.config.ts", (source) => {
    const present = hasStore(source, builder.discovery.appFactory, store);
    return addFactoryObjectMember(
      source,
      "relkit.config.ts",
      [builder.discovery.appFactory],
      present ? [store] : [],
      present ? name : store,
      present
        ? `${propertyKey(name)}: ${definition.expression}`
        : `${store}: { ${propertyKey(name)}: ${definition.expression} }`,
    );
  });
  if (definition.warning)
    yield* builder.warningEffect(definition.warning.code, definition.warning.message);
  // A Postgres entry serves the database service, jobs and events, so a later request reuses it.
  const served =
    definition.adapter === "postgres" ? (["database", "job", "event"] as const) : [capability];
  for (const kind of served)
    yield* builder.registerProfileEffect({
      capability: kind,
      name,
      adapter: definition.adapter,
      isDefault: name === "default" || profiles.length === 0,
    });
});

/**
 * Writes an entry key as written by hand: a plain word unquoted, as `default`, anything else quoted.
 * @param key - The entry key.
 * @returns The property name.
 */
function propertyKey(key: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
}

/**
 * Upper-cases an entry key and turns every other character into `_`, as the entry's variables do.
 * @param key - The entry key.
 * @returns The variable prefix.
 */
function prefix(key: string): string {
  return key.toUpperCase().replace(/[^A-Z0-9]/g, "_");
}

/**
 * Checks whether the app object already has an entry key such as `cache`.
 * @param source - `relkit.config.ts` text.
 * @param factory - The app factory name.
 * @param store - The `defineApp` key.
 * @returns Whether the key is present.
 */
function hasStore(source: string, factory: string, store: string): boolean {
  try {
    const object = readFactoryObject(source, "relkit.config.ts", [factory]);
    return object.properties.some((property) => staticPropertyName(property.name) === store);
  } catch {
    return false;
  }
}
