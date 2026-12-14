import type { InferOutput } from "../schema/index.js";
import type { EventDescriptorAny } from "./define-event.js";

declare global {
  namespace Relkit {
    /** Augmented by `.relkit/generated/event-registry.d.ts` for application event names. */
    interface EventRegistry {}
  }
}

/** Application registry augmented by generated event declarations.
 * @example type Events = EventRegistry
 */
export type EventRegistry = Relkit.EventRegistry;

/** Event IDs known to the generated application registry.
 * @example type Id = EventName
 */
export type EventName = Extract<keyof EventRegistry, string>;

/** How an event function names its event: the event's name (`orders.orderCreated`, design D10) or,
 * as before, its stored ID.
 * @example type Reference = EventReference
 */
export type EventReference = EventName | (keyof Relkit.Names.Events & string);

/** Resolves a registered event descriptor from its stored ID or its name.
 * @example type Created = EventDescriptorByName<"orders.created">
 */
export type EventDescriptorByName<Name extends EventReference> = Name extends EventName
  ? EventRegistry[Name] extends EventDescriptorAny
    ? EventRegistry[Name]
    : never
  : Name extends keyof Relkit.Names.Events
    ? Relkit.Names.Events[Name] extends EventDescriptorAny
      ? Relkit.Names.Events[Name]
      : never
    : never;

/** Decoded payload for a registered event name.
 * @example type Payload = EventInputByName<"orders.created">
 */
export type EventInputByName<Name extends EventReference> = InferOutput<
  EventDescriptorByName<Name>["input"]
>;

/** Version of a registered event contract.
 * @example type Version = EventVersionByName<"orders.created">
 */
export type EventVersionByName<Name extends EventReference> =
  EventDescriptorByName<Name>["version"];
