/**
 * The event provider of an application without an event store. It keeps nothing: a publication
 * runs the ephemeral event functions of its event in this process and returns. It refuses a
 * durable trigger, so a durable function is never run as ephemeral in place of its store.
 */
import type { EventProvider, UnknownEventEnvelope } from "../events/index.js";
import type { ApplicationGraph, ProviderBindingNode } from "../graph/index.js";
import { EventMaterializationError } from "./materialize-events.js";
import type { EventRuntimeProvider, EventTriggerBinding } from "./materialize-events.types.js";

/** The provider an event profile without a binding uses: publication plus trigger registration. */
export type InProcessEventProvider = EventProvider & EventRuntimeProvider;

/**
 * Creates the in-process event provider of one profile.
 * @returns A provider that runs each matching ephemeral trigger once per publication.
 * @example const events = createInProcessEventProvider();
 */
export function createInProcessEventProvider(): InProcessEventProvider {
  const triggers = new Map<string, EventTriggerBinding>();
  const provider: InProcessEventProvider = {
    registerContract: () => undefined,
    registerTrigger: (binding: EventTriggerBinding) => {
      if (binding.delivery !== "ephemeral")
        throw new EventMaterializationError(
          `event function "${binding.targetFunctionId}" is durable and needs a Postgres database, or delivery: "ephemeral".`,
        );
      triggers.set(binding.id, binding);
    },
    publish: (payload, options, context) => {
      const timestamp = new Date().toISOString();
      const envelope: UnknownEventEnvelope = Object.freeze({
        instanceId: `event-${crypto.randomUUID()}`,
        eventId: context.eventId,
        version: context.version,
        payload,
        occurredAt: timestamp,
        publishedAt: timestamp,
        ...(options.key === undefined ? {} : { key: options.key }),
        ...(context.propagation === undefined ? {} : { propagation: context.propagation }),
        attributes: options.attributes ?? {},
      });
      for (const trigger of triggers.values())
        if (trigger.eventId === envelope.eventId && trigger.eventVersion === envelope.version)
          // The server records a failed delivery where it runs; this one is not tried again.
          void trigger.invoke(envelope).catch(() => undefined);
      return { accepted: true as const, ...envelope };
    },
  };
  return Object.freeze(provider);
}

/**
 * Lists the event profiles that the graph uses without an event binding. Their events and their
 * ephemeral functions run on {@link createInProcessEventProvider}.
 * @param graph - Verified application graph.
 * @returns Sorted profile names.
 */
export function inProcessEventProfiles(graph: ApplicationGraph): readonly string[] {
  const bound = new Set(
    graph.nodes.flatMap((node) =>
      node.kind === "provider" && node.capability === "event" ? [node.profile] : [],
    ),
  );
  const used = graph.nodes.flatMap((node) => {
    if (node.kind === "event") return [node.profile];
    if (node.kind !== "trigger" || node.triggerType !== "event") return [];
    const profile = (node.config as { readonly profile?: unknown }).profile;
    return [typeof profile === "string" ? profile : "default"];
  });
  return [...new Set(used)].filter((profile) => !bound.has(profile)).sort();
}

/**
 * The binding an in-process event handle reports: no connection, no features.
 * @param graph - Verified application graph; its application node is the binding's source.
 * @param profile - Event profile.
 * @returns A binding projection that no graph contains.
 */
export function inProcessEventBinding(
  graph: ApplicationGraph,
  profile: string,
): ProviderBindingNode {
  // A graph with an event has nodes, so an owner exists.
  const owner = (graph.nodes.find((node) => node.kind === "app") ?? graph.nodes[0])!;
  const binding: ProviderBindingNode = {
    kind: "provider",
    id: `provider.event.${profile}`,
    source: owner.source,
    capability: "event",
    profile,
    adapter: {
      integrationId: "relkit",
      adapterId: "in-process-events",
      protocolVersion: 1,
      behavior: { delivery: "ephemeral" },
      connectionContract: {},
      connection: {},
      features: [],
    },
    providerSource: { kind: "connected" },
    namedValues: [],
    deploymentRoles: [],
  };
  return Object.freeze(binding);
}
