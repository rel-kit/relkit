import type { JsonValue } from "relkit/contracts";
import type { DeploymentRoleProjection } from "relkit/graph";
import { clean } from "./normalize-graph-utils.js";
import type { GraphNode, NormalizedDescriptor } from "./normalize-types.js";
import { environmentKeyLocations } from "./normalize-source-keys.js";
import { isRecord } from "./normalize-utils.js";

/**
 * Projects data-only application environment metadata.
 * @param value - Declared metadata inspected without coercion.
 * @returns Serializable application environment metadata.
 */
export function environmentMetadata(value: unknown): JsonValue {
  return isRecord(value) && isRecord(value.metadata) ? clean(value.metadata) : {};
}

/**
 * Selects application provider maps including supported legacy aliases.
 * @param value - Declared metadata inspected without coercion.
 * @returns Provider capability names paired with their declared profile maps.
 */
export function providerMaps(value: Record<string, unknown>): [string, unknown][] {
  return [
    "bucket",
    "cache",
    "job",
    "event",
    "model",
    "realtime",
    "agent-state",
    "email",
    "push",
  ].flatMap((capability) => {
    const normalized = value[capability];
    if (
      !isRecord(normalized) ||
      normalized.kind !== "normalized-provider-profiles" ||
      normalized.capability !== capability ||
      !isRecord(normalized.profiles)
    ) {
      return [];
    }
    return [[capability, normalized.profiles]];
  });
}

/**
 * Resolves an explicit or default provider profile selection.
 * @param application - Application descriptor metadata.
 * @param capability - Required provider capability.
 * @param requested - Explicit provider profile selection, when supplied.
 * @returns The selected provider profile, or undefined when no selection exists.
 */
export function selectedProviderProfile(
  application: unknown,
  capability: string,
  requested?: string,
): string | undefined {
  if (!isRecord(application)) return requested;
  const profiles = new Map(providerMaps(application)).get(capability);
  if (!isRecord(profiles)) return requested;
  if (requested !== undefined) return profiles[requested] === undefined ? undefined : requested;
  const defaults = isRecord(application.defaults) ? application.defaults : {};
  const selected = defaults[capability];
  if (typeof selected === "string" && profiles[selected] !== undefined) return selected;
  const names = Object.keys(profiles);
  return names.length === 1 ? names[0] : undefined;
}

/**
 * Reads a descriptor's requested provider profile.
 * @param descriptorKind - Descriptor kind whose deployment requirements are projected.
 * @param value - Declared metadata inspected without coercion.
 * @returns The descriptor's explicit profile name, or undefined.
 */
export function requestedProviderProfile(
  descriptorKind: string,
  value: Record<string, unknown>,
): string | undefined {
  const selected = authoredProfile(descriptorKind, value);
  return typeof selected === "string" ? selected.split(":", 1)[0] : undefined;
}

/** Where each kind of descriptor keeps the entry it names. */
function authoredProfile(descriptorKind: string, value: Record<string, unknown>): unknown {
  if (descriptorKind === "agent") return value.model;
  if (descriptorKind === "job") return value.service ?? value.profile;
  if (descriptorKind === "notification") return pushOf(value)?.profile;
  return value.profile;
}

/**
 * Reads the push options of a notification.
 * @param value - Its declared metadata.
 * @returns The options with their defaults, or undefined when it does not push.
 */
export function pushOf(value: unknown): Record<string, unknown> | undefined {
  const channels = isRecord(value) ? value.channels : undefined;
  return isRecord(channels) && isRecord(channels.push) ? channels.push : undefined;
}

/**
 * Projects the deployment role contracts selected by the application.
 * @param value - Declared metadata inspected without coercion.
 * @returns Declared deployment roles and their data-only contracts.
 */
export function deploymentRoleProjections(value: unknown): readonly DeploymentRoleProjection[] {
  if (!isRecord(value)) return [];
  return (["engine", "host"] as const).flatMap((role) => {
    const selected = value[role];
    if (typeof selected === "string") {
      return [{ role, integrationId: selected, protocolVersion: 1 as const, configuration: {} }];
    }
    if (
      !isRecord(selected) ||
      selected.kind !== "deployment-integration" ||
      selected.role !== role ||
      typeof selected.integrationId !== "string" ||
      selected.protocolVersion !== 1
    ) {
      return [];
    }
    return [
      {
        role,
        integrationId: selected.integrationId,
        protocolVersion: 1 as const,
        configuration: clean(selected.configuration ?? {}),
      },
    ];
  });
}

/**
 * Projects named environment declarations into graph nodes.
 * @param descriptor - Normalized descriptor whose identity and metadata are inspected.
 * @param sources - Application files. Evaluation does not record where `defineEnv` was called, so
 * a variable's key is found in the source; a variable not found there keeps the app's location.
 * @returns Graph nodes for named environment declarations.
 */
export function environmentNodes(
  descriptor: NormalizedDescriptor,
  sources: readonly { readonly fileName: string; readonly text: string }[] = [],
): GraphNode[] {
  const value = isRecord(descriptor.value) ? descriptor.value : {};
  const env = isRecord(value.env) && isRecord(value.env.metadata) ? value.env.metadata : {};
  const locations = environmentKeyLocations(sources, descriptor.source.file);
  return Object.entries(env).map(([name, metadata]) => {
    const data = isRecord(metadata) ? metadata : {};
    return {
      kind: "env",
      id: name,
      source: locations.get(name) ?? descriptor.source,
      name,
      type: typeof data.type === "string" ? data.type : "",
      requiredIn: textList(data.requiredIn),
      hasDefault: data.hasDefault === true,
      sensitive: data.sensitive === true,
      ...(typeof data.description === "string" ? { description: data.description } : {}),
    };
  });
}

/**
 * Retains textual items from an optional metadata array.
 * @param value - Declared metadata inspected without coercion.
 * @returns Only string-valued entries, preserving input order.
 */
function textList(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}
