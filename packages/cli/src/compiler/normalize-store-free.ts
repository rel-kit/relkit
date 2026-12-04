/**
 * Which uses need no store. An application without an event entry still publishes events and runs
 * their ephemeral functions in process; only a durable event function needs a Postgres `database`.
 */
import { providerMaps } from "./normalize-graph-app.js";
import type { NormalizedDescriptor, NormalizationWork } from "./normalize-types.js";
import { isRecord } from "./normalize-utils.js";

/**
 * Tells whether a descriptor without a connection runs in process because no entry serves events:
 * an ephemeral event function, or an event that no durable function consumes.
 * @param work - Invocation-owned normalization state.
 * @param descriptor - Descriptor whose provider selection found no entry.
 * @returns True when the descriptor needs no event store.
 */
export function runsInProcess(work: NormalizationWork, descriptor: NormalizedDescriptor): boolean {
  if (descriptor.kind !== "event" && descriptor.kind !== "event-trigger") return false;
  const application = work.descriptors.find((entry) => entry.kind === "app")?.value;
  const entries = new Map(providerMaps(isRecord(application) ? application : {})).get("event");
  if (isRecord(entries) && Object.keys(entries).length > 0) return false;
  if (descriptor.kind === "event-trigger") return !isDurableTrigger(descriptor);
  return !work.descriptors.some(
    (entry) =>
      entry.kind === "event-trigger" &&
      isDurableTrigger(entry) &&
      isRecord(entry.value) &&
      entry.value.eventId === descriptor.id,
  );
}

/**
 * Tells whether an event trigger keeps its deliveries.
 * @param descriptor - Generated event trigger.
 * @returns True unless its delivery is `ephemeral`.
 */
function isDurableTrigger(descriptor: NormalizedDescriptor): boolean {
  return !isRecord(descriptor.value) || descriptor.value.delivery !== "ephemeral";
}
