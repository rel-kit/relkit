/** Plans the `defineApp` entry a selected feature needs, reusing an existing entry of its kind and keeping incompatible-entry diagnostics. */

import { configureProviderProfile } from "./provider-profile-publication.js";
import { ensureEnvironmentEffect } from "./provider-environment.js";
export { ensureEnvironmentEffect } from "./provider-environment.js";
import { Effect } from "effect";

import { observeExecution } from "relkit/contracts/operation";

import { GeneratorFileSystem } from "create-relkit/generator-filesystem";

import {
  scaffoldErrors,
  type GeneratorDomainError,
  type GeneratorIoError,
} from "create-relkit/generator-errors";

import { runGeneratorPromise } from "create-relkit/generator-runtime";

import { normalizeArtifactName } from "./add-name.js";

import { PlanBuilder } from "./plan-builder.js";

import type { DiscoveredProfile } from "./project-discovery-types.js";

import { defaultProviderProfile } from "./provider-planning-definitions.js";

/**
 * Plans ensure provider profile through the owning request and typed filesystem authority.
 * @param builder - Per-request planning owner.
 * @param capability - Requested provider capability.
 * @param options - Explicit options retaining existing defaults.
 * @returns The reused or newly planned provider profile name.
 */
export const ensureProviderProfileEffect = Effect.fn("Scaffold.ensureProviderProfile")(
  function* (
    builder: PlanBuilder,
    capability: ProviderCapability,
    options: EnsureProfileOptions = {},
  ): Effect.fn.Return<string, GeneratorDomainError | GeneratorIoError, GeneratorFileSystem> {
    const configCapability = STORE[capability];
    const profiles = builder.profiles.filter((item) => item.capability === capability);
    const explicitSource = options.provider !== undefined || options.source !== undefined;
    if (options.requested) {
      const existing = profiles.find((item) => item.name === options.requested);
      if (existing && !explicitSource) return yield* reuseProfileEffect(builder, existing);
    } else if (!explicitSource) {
      const configured =
        profiles.find((item) => item.isDefault) ??
        (profiles.length === 1 ? profiles[0] : undefined);
      if (configured) return yield* reuseProfileEffect(builder, configured);
    }
    const name = normalizeArtifactName(
      options.requested ?? defaultProviderProfile(capability, options.provider, options.source),
    ).fileStem;
    const definition = definitionFor(capability, options);
    const existing = profiles.find((item) => item.name === name);
    const taken = builder.profiles.find(
      (item) =>
        item.name === name &&
        storeOf(item.capability) === configCapability &&
        !profiles.includes(item),
    );
    if (existing === undefined && taken !== undefined)
      usage(
        `${configCapability}.${name} is ${taken.adapter ?? "another entry"}, which does not serve ${capability}; name another entry.`,
      );
    if (existing) {
      if (existing.adapter && !sameProviderAdapter(existing.adapter, definition.adapter)) {
        usage(
          `Provider profile ${name} already uses ${existing.adapter}, not ${definition.adapter}.`,
        );
      }
      return yield* reuseProfileEffect(builder, existing);
    }
    yield* configureProviderProfile(
      builder,
      capability,
      options,
      configCapability,
      profiles,
      name,
      definition,
    );
    return name;
  },
  (effect) =>
    observeExecution("generator", "planning.ensureProviderProfile", scaffoldErrors(effect)),
);

/** The `defineApp` key whose entries serve each feature kind. */
const STORE = { cache: "cache", bucket: "storage", event: "database", job: "database" } as const;

/**
 * Names the `defineApp` key of a discovered entry.
 * @param capability - A feature kind the entry serves.
 * @returns The key, or `providers` for job services and models.
 */
function storeOf(capability: string): string {
  return capability === "database"
    ? "database"
    : ((STORE as Record<string, string>)[capability] ?? "providers");
}

/**
 * Reuses an existing entry.
 * @param _builder - Per-request planning owner.
 * @param profile - Selected entry.
 * @returns The existing entry key.
 */
const reuseProfileEffect = Effect.fn("Scaffold.reuseProfile")(
  function* (_builder: PlanBuilder, profile: DiscoveredProfile) {
    return profile.name;
  },
  (effect) => observeExecution("generator", "planning.reuseProfile", effect),
);

/**
 * Preserves the ensureProviderProfile Promise compatibility API.
 * @param builder - Per-request planning owner.
 * @param capability - Requested provider capability.
 * @param options - Explicit options retaining existing defaults.
 * @returns The chosen existing or newly planned provider profile name.
 */
export function ensureProviderProfile(
  builder: PlanBuilder,
  capability: ProviderCapability,
  options: EnsureProfileOptions = {},
): Promise<string> {
  return runGeneratorPromise(ensureProviderProfileEffect(builder, capability, options));
}

/**
 * Preserves the ensureEnvironment Promise compatibility API.
 * @param builder - Per-request planning owner.
 * @param name - Authored name or declaration key.
 * @param definition - Rendered environment schema expression.
 * @param example - Example value included only when adding a declaration.
 * @returns Completion after the existing contract has been applied.
 */
export function ensureEnvironment(
  builder: PlanBuilder,
  name: string,
  definition: string,
  example = "",
): Promise<void> {
  return runGeneratorPromise(ensureEnvironmentEffect(builder, name, definition, example));
}

import { definitionFor, usage, sameProviderAdapter } from "./provider-profile-definition.js";

import type { ProviderCapability, EnsureProfileOptions } from "./provider-planning.types.js";
export type { ProviderCapability, EnsureProfileOptions } from "./provider-planning.types.js";
