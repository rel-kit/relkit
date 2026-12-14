import { Effect } from "effect";
import { nameOfStoredId } from "relkit/contracts";
import { runCompilerSync } from "./compatibility.js";
import { observeCompiler } from "./observability.js";
import { add } from "./normalize-pass-utils.js";
import { isRecord } from "./normalize-utils.js";
import {
  NORMALIZE_CODES,
  type NormalizedDescriptor,
  type NormalizationWork,
} from "./normalize-types.js";

/**
 * Separates event-only functions from event trigger bindings.
 * @param work - Invocation-owned descriptors, indexes, and diagnostics.
 * @param descriptors - Ordered descriptors to normalize.
 * @returns A lazy effect yielding the checked result; findings append to the workspace diagnostics.
 * @remarks Unexpected metadata access failures remain defects.
 * @see {@link normalizeCompilationEffect} for ordered stage composition.
 */
export const normalizeEventFunctionsEffect = Effect.fn("Compiler.normalizeEventFunctions")(
  function* (work: NormalizationWork, descriptors: readonly NormalizedDescriptor[]) {
    const ids = new Set(descriptors.map((descriptor) => descriptor.id));
    const events = eventIndex(descriptors);
    return descriptors.flatMap((original) => {
      if (original.kind !== "function" || !isRecord(original.value)) return [original];
      if (original.value.invocationMode !== "event-only") return [original];
      const descriptor = resolveEventName(work, events, original);
      const triggerId = `relkit.event.${descriptor.id}.trigger`;
      if (ids.has(triggerId)) {
        add(
          work,
          descriptor,
          NORMALIZE_CODES.eventTriggerCollision,
          `Event function "${descriptor.id}" reserves trigger ID "${triggerId}", but that ID is already declared.`,
          "error",
          undefined,
          `Rename the authored descriptor using "${triggerId}".`,
        );
      }
      return [descriptor, eventTrigger(descriptor, triggerId)];
    });
  },
  (effect, work, descriptors) =>
    observeCompiler("normalization", "normalizeEventFunctions", effect, () => ({
      descriptors: work.descriptors.length,
      diagnostics: work.diagnostics.length,
    })),
);

/**
 * Separates event-only functions from event trigger bindings.
 * @param work - Invocation-owned descriptors, indexes, and diagnostics.
 * @param descriptors - Ordered descriptors to normalize.
 * @returns The checked result after executing the Effect at the compatibility boundary.
 * @remarks Unexpected metadata access failures remain defects.
 * @see {@link normalizeCompilationEffect} for ordered stage composition.
 */
export function normalizeEventFunctions(
  work: NormalizationWork,
  descriptors: readonly NormalizedDescriptor[],
): NormalizedDescriptor[] {
  return runCompilerSync(normalizeEventFunctionsEffect(work, descriptors));
}

/** Event stored IDs, and each name with the stored ID that has it (null when two share it). */
interface EventIndex {
  readonly ids: ReadonlySet<string>;
  readonly names: ReadonlyMap<string, string | null>;
}

/**
 * Indexes the events by stored ID and by name.
 * @param descriptors - The identified descriptors.
 * @returns The index.
 */
function eventIndex(descriptors: readonly NormalizedDescriptor[]): EventIndex {
  const ids = new Set<string>();
  const names = new Map<string, string | null>();
  for (const { kind, id } of descriptors) {
    if (kind !== "event") continue;
    ids.add(id);
    // Only `<service>.<word>` IDs have a name; a one-word stored ID is read as written.
    if (!id.includes(".")) continue;
    const name = nameOfStoredId(id);
    names.set(name, names.has(name) && names.get(name) !== id ? null : id);
  }
  return { ids, names };
}

/**
 * Reads an event function's `event` as a stored ID or as the event's name (design D10). A name
 * becomes the stored ID it has; a stored ID whose name is spelled otherwise keeps working and is
 * reported, so the developer can write the name.
 * @param work - Normalization state, for the warning.
 * @param events - The events by stored ID and name.
 * @param descriptor - An event-only function.
 * @returns The function, with `event` as a stored ID where its name resolved.
 */
function resolveEventName(
  work: NormalizationWork,
  events: EventIndex,
  descriptor: NormalizedDescriptor,
): NormalizedDescriptor {
  const value = descriptor.value as Record<string, unknown>;
  const event = value.event;
  if (typeof event !== "string") return descriptor;
  if (events.ids.has(event)) {
    const name = nameOfStoredId(event);
    if (event.includes(".") && name !== event)
      add(
        work,
        descriptor,
        NORMALIZE_CODES.eventIdReference,
        `Event function "${descriptor.id}" names its event by stored ID "${event}"; its name is "${name}".`,
        "warning",
        undefined,
        `Write event: "${name}".`,
      );
    return descriptor;
  }
  const id = events.names.get(event);
  return typeof id === "string" ? { ...descriptor, value: { ...value, event: id } } : descriptor;
}

/**
 * Builds the event trigger binding for an event-only function.
 * @param descriptor - Normalized descriptor whose identity and metadata are inspected.
 * @param triggerId - Stable identity assigned to the generated event trigger.
 * @returns The event trigger descriptor for the event-only function.
 */
function eventTrigger(descriptor: NormalizedDescriptor, triggerId: string): NormalizedDescriptor {
  const value = descriptor.value as Record<string, unknown>;
  return {
    kind: "event-trigger",
    id: triggerId,
    source: descriptor.source,
    exportName: `<generated:${descriptor.exportName}>`,
    exportKind: "named",
    value: {
      id: triggerId,
      ref: { kind: "event-trigger", id: triggerId },
      target: { ref: { kind: "function", id: descriptor.id } },
      eventId: value.event,
      delivery: value.delivery,
      profile: value.profile,
      retry: value.retry,
      concurrency: value.concurrency,
      timeoutMs: value.timeoutMs,
      generated: {
        generated: true,
        generatedBy: "event-function",
        functionId: descriptor.id,
      },
    },
  };
}
