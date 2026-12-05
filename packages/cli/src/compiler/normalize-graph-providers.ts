import type { BindingProjection } from "./normalize-graph-providers.types.js";
import type { ProviderAdapterProjection, ProviderSourceProjection } from "relkit/graph";
import { providerMaps } from "./normalize-graph-app.js";
import {
  projectConnection,
  projectConnectionContract,
  projectNamedValues,
} from "./normalize-graph-provider-fields.js";
import { clean } from "./normalize-graph-utils.js";
import { providerEntryLocation } from "./normalize-source-keys.js";
import type { GraphNode, NormalizedDescriptor } from "./normalize-types.js";
import { isRecord } from "./normalize-utils.js";

/**
 * Projects application provider bindings into canonical graph nodes.
 * @param descriptor - Normalized descriptor whose identity and metadata are inspected.
 * @param sources - Application files, used to locate each binding's entry; a binding not found
 * there keeps the app's location.
 * @returns Canonical provider binding graph nodes.
 */
export function providerNodes(
  descriptor: NormalizedDescriptor,
  sources: readonly { readonly fileName: string; readonly text: string }[] = [],
): GraphNode[] {
  const value = isRecord(descriptor.value) ? descriptor.value : {};
  return providerMaps(value)
    .sort(([left], [right]) => left.localeCompare(right))
    .flatMap(([capability, profiles]) =>
      isRecord(profiles)
        ? Object.entries(profiles)
            .sort(([left], [right]) => left.localeCompare(right))
            .flatMap(([profile, candidate]) => {
              const projection = projectBinding(capability, profile, candidate);
              return projection === undefined
                ? []
                : [
                    {
                      kind: "provider",
                      id: providerBindingId(capability, profile),
                      source:
                        providerEntryLocation(
                          sources,
                          descriptor.source.file,
                          capability,
                          profile,
                        ) ?? descriptor.source,
                      ...projection,
                    },
                  ];
            })
        : [],
    );
}

/**
 * Creates a stable provider identity from capability and profile.
 * @param capability - Required provider capability.
 * @param profile - Selected provider profile identity.
 * @returns A capability/profile-scoped stable provider node ID.
 */
export function providerBindingId(capability: string, profile: string): string {
  return `provider.${capability}.${profile}`;
}

/**
 * Projects a selected adapter and its provider configuration.
 * @param capability - Required provider capability.
 * @param profile - Selected provider profile identity.
 * @param candidate - Untrusted candidate binding metadata.
 * @returns The selected adapter's data-only binding projection, or undefined.
 */
function projectBinding(
  capability: string,
  profile: string,
  candidate: unknown,
): BindingProjection | undefined {
  if (!isRecord(candidate) || candidate.kind !== "normalized-provider-source") return undefined;
  const adapter = projectAdapter(capability, candidate.adapter);
  const providerSource = projectSource(candidate.source);
  if (adapter === undefined || providerSource === undefined) return undefined;
  const namedValues = projectNamedValues(candidate.adapter, adapter.connectionContract);
  return {
    capability: capability as BindingProjection["capability"],
    profile,
    adapter: { ...adapter, connection: projectConnection(candidate.adapter, adapter) },
    providerSource,
    namedValues,
    deploymentRoles: [],
  };
}

/**
 * Projects adapter identity and protocol metadata for a capability.
 * @param capability - Required provider capability.
 * @param value - Declared metadata inspected without coercion.
 * @returns Adapter identity and protocol metadata, or undefined when invalid.
 */
function projectAdapter(
  capability: string,
  value: unknown,
): Omit<ProviderAdapterProjection, "connection"> | undefined {
  if (!isRecord(value) || value.kind !== "provider-adapter" || value.protocolVersion !== 1)
    return undefined;
  const integration = isRecord(value.integration) ? value.integration : {};
  const adapterCapability = isRecord(value.capability) ? value.capability : {};
  const contract = isRecord(value.connectionContract) ? value.connectionContract.fields : undefined;
  const behavior = isRecord(value.behavior) ? value.behavior.value : undefined;
  if (
    typeof integration.integrationId !== "string" ||
    adapterCapability.id !== capability ||
    typeof value.adapterId !== "string" ||
    !isRecord(contract) ||
    behavior === undefined
  ) {
    return undefined;
  }
  return {
    integrationId: integration.integrationId,
    adapterId: value.adapterId,
    protocolVersion: 1,
    behavior: clean(behavior),
    connectionContract: projectConnectionContract(contract),
    features: Array.isArray(value.features)
      ? value.features
          .flatMap((feature) =>
            isRecord(feature) && feature.capability === capability && typeof feature.id === "string"
              ? [feature.id]
              : [],
          )
          .sort()
      : [],
  };
}

/**
 * Projects provider source metadata without retaining executable values.
 * @param value - Declared metadata inspected without coercion.
 * @returns Data-only provider source metadata, or undefined.
 */
function projectSource(value: unknown): ProviderSourceProjection | undefined {
  return isRecord(value) && value.kind === "connected" ? { kind: "connected" } : undefined;
}
