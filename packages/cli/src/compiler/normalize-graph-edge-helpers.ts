import type { GraphEdgeAdder } from "./normalize-graph-edge-helpers.types.js";
export type { GraphEdgeAdder } from "./normalize-graph-edge-helpers.types.js";
import { middlewareForRouteEffect } from "./middleware-coverage.js";
import { Effect } from "effect";
import { runCompilerSync } from "./compatibility.js";
import {
  pushOf,
  requestedProviderProfile,
  selectedProviderProfile,
} from "./normalize-graph-app.js";
import type { NormalizedDescriptor, NormalizationWork } from "./normalize-types.js";
import { isRecord, refId } from "./normalize-utils.js";
import { graphIdForDescriptor, graphIdForReference } from "./normalize-graph-id.js";
import { listedEntries, listOwnerId } from "./dependency-lists.js";

const dependencyEdges: Readonly<Record<string, string>> = {
  functions: "calls-function",
  events: "publishes-event",
  channels: "triggers-channel",
  databases: "uses-database",
  tasks: "triggers-task",
  jobs: "enqueues-job",
  buckets: "uses-bucket",
  cache: "uses-cache",
  agents: "invokes-agent",
  emails: "uses-email",
  pdfs: "uses-pdf",
  notifications: "uses-notification",
};

/**
 * Adds an edge to the selected provider profile.
 * @param add - Graph edge accumulator owned by this operation.
 * @param descriptor - Normalized descriptor whose identity and metadata are inspected.
 * @param value - Declared metadata inspected without coercion.
 * @param work - Invocation-owned normalization state, indexes, and diagnostics.
 * @returns Nothing; updates only the supplied diagnostics, indexes, or accumulators.
 */
export function addProviderEdge(
  add: GraphEdgeAdder,
  descriptor: NormalizedDescriptor,
  value: Record<string, unknown>,
  work: NormalizationWork,
): void {
  const application = work.descriptors.find((entry) => entry.kind === "app")?.value;
  for (const [capability, requested] of providerCapabilities(descriptor.kind, value)) {
    const profile = selectedProviderProfile(application, capability, requested) ?? "default";
    const bindingId = `provider.${capability}.${profile}`;
    if (work.nodes.some((node) => node.kind === "provider" && node.id === bindingId)) {
      add("uses-provider-profile", graphIdForDescriptor(descriptor), bindingId);
    }
  }
}

/**
 * Adds graph edges for declared executable lifecycle hooks.
 * @param add - Graph edge accumulator owned by this operation.
 * @param descriptor - Normalized descriptor whose identity and metadata are inspected.
 * @param value - Declared metadata inspected without coercion.
 * @returns Nothing; updates only the supplied diagnostics, indexes, or accumulators.
 */
export function addHookEdges(
  add: GraphEdgeAdder,
  descriptor: NormalizedDescriptor,
  value: Record<string, unknown>,
): void {
  if (descriptor.kind === "task") {
    const ownerId = graphIdForDescriptor(descriptor);
    for (const phase of ["start", "success", "failure"] as const) {
      const field = phase === "start" ? "onStart" : phase === "success" ? "onSuccess" : "onFailure";
      const hook = value[field];
      if (typeof hook === "function" || (isRecord(hook) && hook.$relkit === "function"))
        add("uses-hook", ownerId, `${ownerId}.${phase}`, { phase });
    }
    return;
  }
  for (const phase of ["before", "after"] as const) {
    const hook = value[phase === "before" ? "onBefore" : "onAfter"];
    if (typeof hook === "function" || (isRecord(hook) && hook.$relkit === "function")) {
      add(
        "uses-hook",
        graphIdForDescriptor(descriptor),
        `${graphIdForDescriptor(descriptor)}.${phase}`,
        { phase },
      );
    }
  }
}

/**
 * Adds event consumption edges for a descriptor.
 * @param add - Graph edge accumulator owned by this operation.
 * @param descriptor - Normalized descriptor whose identity and metadata are inspected.
 * @param work - Invocation-owned normalization state, indexes, and diagnostics.
 * @returns Nothing; updates only the supplied diagnostics, indexes, or accumulators.
 */
export function addEventEdges(
  add: GraphEdgeAdder,
  descriptor: NormalizedDescriptor,
  work: NormalizationWork,
): void {
  const value = isRecord(descriptor.value) ? descriptor.value : {};
  if (typeof value.eventId === "string") add("listens-to-event", descriptor.id, value.eventId);
}

/**
 * Adds typed graph edges for declared descriptor dependencies.
 * @param add - Graph edge accumulator owned by this operation.
 * @param descriptor - Normalized descriptor whose identity and metadata are inspected.
 * @param dependencies - Declared descriptor dependency groups.
 * @param work - Invocation-owned normalization state, indexes, and diagnostics.
 * @returns Nothing; updates only the supplied diagnostics, indexes, or accumulators.
 */
export function addDependencyEdges(
  add: GraphEdgeAdder,
  descriptor: NormalizedDescriptor,
  dependencies: unknown,
  work: NormalizationWork,
): void {
  if (!isRecord(dependencies)) return;
  const listed = listedEntries(dependencies, work, listOwnerId(descriptor));
  if (listed !== undefined) {
    for (const { kind: list, targets } of listed) {
      const kind = descriptor.kind === "task" ? taskDependencyEdge(list) : dependencyEdges[list];
      if (kind === undefined) continue;
      for (const target of targets)
        add(kind, graphIdForDescriptor(descriptor), graphIdForDescriptor(target));
    }
    return;
  }
  for (const [name, refs] of Object.entries(dependencies)) {
    const kind = descriptor.kind === "task" ? taskDependencyEdge(name) : dependencyEdges[name];
    if (kind === undefined || !isRecord(refs)) continue;
    for (const reference of Object.values(refs)) {
      const target = graphIdForReference(work, reference);
      if (target) add(kind, graphIdForDescriptor(descriptor), target);
    }
  }
}

/**
 * Selects the graph edge category for a task dependency group.
 * @param name - Declared binding or parameter name.
 * @returns The graph edge kind for the dependency group, or undefined.
 */
function taskDependencyEdge(name: string): string | undefined {
  return name === "jobs" ? "triggers-job" : dependencyEdges[name];
}

/**
 * Adds graph edges to an agent's declared tools.
 * @param add - Graph edge accumulator owned by this operation.
 * @param agentId - Stable ID of the owning agent.
 * @param tools - Declared agent tools or normalized tool descriptors.
 * @returns Nothing; updates only the supplied diagnostics, indexes, or accumulators.
 */
export function addToolEdges(add: GraphEdgeAdder, agentId: string, tools: unknown): void {
  if (!Array.isArray(tools)) return;
  for (const tool of tools) {
    const toolId = refId(tool);
    if (toolId) add("uses-tool", agentId, toolId);
  }
}

/**
 * Adds HTTP target, middleware, and transform edges for a route.
 * @param add - Graph edge accumulator owned by this operation.
 * @param descriptor - Normalized descriptor whose identity and metadata are inspected.
 * @param value - Declared metadata inspected without coercion.
 * @param work - Invocation-owned normalization state, indexes, and diagnostics.
 * @returns A lazy effect appending route edges in the caller's runtime.
 */
export const addRouteEdgesEffect = Effect.fnUntraced(function* (
  add: GraphEdgeAdder,
  descriptor: NormalizedDescriptor,
  value: Record<string, unknown>,
  work: NormalizationWork,
) {
  for (const middleware of yield* middlewareForRouteEffect(descriptor, work)) {
    add("uses-middleware", descriptor.id, middleware.id, {
      order: middleware.order,
      match: middleware.match,
    });
  }
  const store = isRecord(value.rateLimit) ? refId(value.rateLimit.store) : undefined;
  if (store !== undefined) add("uses-cache", descriptor.id, store);
  const mountedService = isRecord(value.auth) ? refId(value.auth.service) : undefined;
  if (mountedService !== undefined) add("mounts-service", descriptor.id, mountedService);
});

/** Appends route edges at the synchronous compatibility boundary. */
export function addRouteEdges(
  add: GraphEdgeAdder,
  descriptor: NormalizedDescriptor,
  value: Record<string, unknown>,
  work: NormalizationWork,
): void {
  runCompilerSync(addRouteEdgesEffect(add, descriptor, value, work));
}

/**
 * Recognizes descriptor kinds that bind an executable target.
 * @param kind - Descriptor or syntax category.
 * @returns True when this descriptor kind owns an executable target edge.
 */
export function isTargetingDescriptor(kind: string): boolean {
  return kind === "route" || kind === "event-trigger" || kind === "job" || kind === "tool";
}

/**
 * Selects provider capabilities required by a descriptor kind.
 * @param kind - Descriptor or syntax category.
 * @param value - Declared metadata inspected without coercion.
 * @returns Required capabilities paired with their selected profile names.
 */
export function providerCapabilities(
  kind: string,
  value: Record<string, unknown>,
): readonly (readonly [string, string | undefined])[] {
  if (kind === "agent") {
    const stateProfile = typeof value.stateProfile === "string" ? value.stateProfile : undefined;
    const nativeModel = value.model !== undefined && typeof value.model !== "string";
    // A client-exposed agent keeps state even without `state`: the selection rule picks it.
    const keepsState = stateProfile !== undefined || value.client !== undefined;
    return [
      ...(value.execution === "graph" || nativeModel
        ? []
        : [["model", requestedProviderProfile(kind, value)] as const]),
      ...(keepsState ? [["agent-state", stateProfile] as const] : []),
    ];
  }
  if (kind === "channel") {
    return [["realtime", typeof value.profile === "string" ? value.profile : undefined]];
  }
  if (kind === "notification" && pushOf(value) !== undefined)
    return [["push", requestedProviderProfile(kind, value)]];
  const capability = (
    {
      bucket: "bucket",
      cache: "cache",
      job: "job",
      event: "event",
      "event-trigger": "event",
      email: "email",
    } as Record<string, string>
  )[kind];
  return capability === undefined ? [] : [[capability, requestedProviderProfile(kind, value)]];
}
