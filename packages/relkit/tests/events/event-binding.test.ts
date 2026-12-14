import { describe, expect, test } from "vitest";
import { Effect } from "effect";
import { defineFunction } from "../../src/functions/index.js";
import { bindDescriptorIdentity, getDescriptorIdentity } from "../../src/invocation/index.js";
import { s } from "../../src/schema/index.js";
import { defineEvent } from "../../src/events/define-event.js";
import { defineEventFunction } from "../../src/events/define-event-function.js";
import {
  bindFunctionEvents,
  bindFunctionEventsEffect,
} from "../../src/events/event-function-target.js";
import { EventBindingError } from "../../src/events/event-errors.js";

const event = defineEvent({ id: "orders.created", input: s.object({ orderId: s.string() }) });
const consumer = () =>
  defineEventFunction({
    id: "receipt.send",
    event: "orders.created" as never,
    handler: () => {},
  });

describe("event contract binding", () => {
  test("a bound function carries the sensitive fields of its event for the engine", () => {
    const sensitive = defineEvent({
      id: "orders.created",
      input: s.object({ orderId: s.string(), cardNumber: s.string() }),
      sensitiveFields: ["cardNumber"],
    });
    const bound = bindFunctionEvents(consumer(), sensitive) as { sensitiveInputFields?: unknown };
    expect(bound.sensitiveInputFields).toEqual(["cardNumber"]);
    // It is not an authored field of the descriptor, so it is not enumerable.
    expect(Object.keys(bound)).not.toContain("sensitiveInputFields");
    expect(bindFunctionEvents(consumer(), event)).not.toHaveProperty("sensitiveInputFields");
  });

  test("an event function naming its event binds to the event its name stands for", () => {
    const dotted = defineEvent({
      id: "orders.order-created",
      input: s.object({ orderId: s.string() }),
    });
    const byName = defineEventFunction({
      id: "receipt.on-created",
      event: "orders.orderCreated" as never,
      handler: () => {},
    });
    expect(bindFunctionEvents(byName, dotted).input).toBe(dotted.input);
  });

  test("binds the consumed contract without losing identity", () => {
    const bound = bindFunctionEvents(consumer(), event);
    expect(bound.input).toBe(event.input);
    expect(Object.isFrozen(bound)).toBe(true);
    const callable = defineFunction({
      id: "orders.create",
      input: s.unknown(),
      output: s.void(),
      handler: () => {},
    });
    const unchanged = Effect.runSync(bindFunctionEventsEffect(callable, undefined));
    expect(unchanged.input).toBe(callable.input);
    expect(Object.isFrozen(unchanged)).toBe(true);
  });

  test.each([
    [() => bindFunctionEvents(consumer(), undefined), "no matching event contract"],
    [
      () => bindFunctionEvents(consumer(), defineEvent({ id: "other", input: s.unknown() })),
      "no matching event contract",
    ],
    [() => bindFunctionEvents(consumer(), { ...event, version: 0 }), "Invalid event descriptor"],
  ])("rejects invalid binding %#", (operation, message) => {
    expect(operation).toThrow(message);
  });

  test("reports binding failures by tag in the Effect channel", () => {
    const failure = Effect.runSync(Effect.flip(bindFunctionEventsEffect(consumer(), undefined)));
    expect(failure).toBeInstanceOf(EventBindingError);
    expect(failure._tag).toBe("EventBindingError");
  });

  test("preserves a bound function identity", () => {
    const publisher = defineFunction({
      input: s.unknown(),
      output: s.void(),
      handler: () => {},
    });
    bindDescriptorIdentity(publisher, "orders.create");
    const bound = bindFunctionEvents(publisher, undefined);
    expect(getDescriptorIdentity(bound)).toBe("orders.create");
  });

  test("rejects malformed function descriptors and catches binding defects", () => {
    expect(() => bindFunctionEvents({ ...consumer(), handler: undefined }, event)).toThrow(
      "Invalid event function",
    );
    const descriptor = new Proxy(
      { id: "orders.create" },
      {
        ownKeys: () => {
          throw new Error("descriptor unavailable");
        },
      },
    );
    const failure = Effect.runSync(Effect.flip(bindFunctionEventsEffect(descriptor, undefined)));
    expect(failure).toBeInstanceOf(EventBindingError);
    expect(failure.message).toBe("descriptor unavailable");
  });
});
