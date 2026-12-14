import { deepFreeze, nameOfStoredId } from "../contracts/index.js";
import { Effect } from "effect";
import {
  bindDescriptorIdentity,
  getDescriptorIdentity,
  isDescriptorIdentityBound,
} from "../invocation/index.js";
import { assertEventDescriptorEffect } from "./define-event.js";
import { isEventFunctionDescriptorEffect } from "./define-event-function.js";
import { EventBindingError } from "./event-errors.js";
import { observeEvent, runEventSync } from "./event-observability.js";
import type { EventDescriptorAny, FunctionWithEvents } from "./event-function-target.types.js";

/** Binds validated event contracts into a generated function target.
 * @param descriptor - Function receiving the bindings.
 * @param consumed - Event consumed by an event-only function, if any.
 * @returns A frozen bound target.
 * @throws TypeError if the consumed contract is missing or invalid.
 * @example bindFunctionEvents(onOrderCreated, orderCreated)
 */
export function bindFunctionEvents<T extends FunctionWithEvents>(
  descriptor: T,
  consumed: EventDescriptorAny | undefined,
): T {
  try {
    return runEventSync(bindFunctionEventsEffect(descriptor, consumed));
  } catch (error) {
    if (error instanceof EventBindingError) throw new TypeError(error.message);
    throw error;
  }
}

/** Binds event contracts with typed failures in an Effect workflow.
 * @param descriptor - Function receiving the bindings.
 * @param consumed - Event consumed by an event-only function, if any.
 * @returns An Effect succeeding with the frozen target or failing with EventBindingError.
 * @example Effect.runSync(bindFunctionEventsEffect(onOrderCreated, orderCreated))
 */
export function bindFunctionEventsEffect<T extends FunctionWithEvents>(
  descriptor: T,
  consumed: EventDescriptorAny | undefined,
): Effect.Effect<T, EventBindingError> {
  return observeEvent(
    "function.bindEvents",
    Effect.fn("Events.bindFunctionEvents")(function* () {
      if (consumed !== undefined)
        yield* assertEventDescriptorEffect(consumed).pipe(
          Effect.mapError((error) => new EventBindingError({ message: error.message })),
        );
      if (
        descriptor.invocationMode === "event-only" &&
        !(yield* isEventFunctionDescriptorEffect(descriptor))
      )
        return yield* new EventBindingError({
          message: `Invalid event function "${descriptor.id}"`,
        });
      // `event` holds the event's stored ID or, from 1.3, its name.
      if (
        descriptor.invocationMode === "event-only" &&
        (consumed === undefined ||
          (descriptor.event !== consumed.id &&
            descriptor.event !== getDescriptorIdentity(consumed) &&
            descriptor.event !== nameOfStoredId(getDescriptorIdentity(consumed))))
      ) {
        return yield* new EventBindingError({
          message: `Event function "${descriptor.id}" has no matching event contract`,
        });
      }
      return yield* Effect.try({
        try: () => {
          const target = deepFreeze(
            Object.defineProperties(
              {},
              {
                ...Object.getOwnPropertyDescriptors(descriptor),
                ...(consumed === undefined
                  ? {}
                  : { input: { value: consumed.input, enumerable: true } }),
                // The engine replaces these fields with the redaction marker where it records
                // the function's input; the handler receives the payload unchanged.
                ...(consumed?.sensitiveFields === undefined
                  ? {}
                  : { sensitiveInputFields: { value: consumed.sensitiveFields } }),
              },
            ),
          ) as T;
          if (isDescriptorIdentityBound(descriptor))
            bindDescriptorIdentity(target, getDescriptorIdentity(descriptor));
          return target;
        },
        catch: (cause) =>
          new EventBindingError({
            message: cause instanceof Error ? cause.message : "Event binding failed",
          }),
      });
    })(),
  );
}
