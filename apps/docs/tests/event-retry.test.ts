/** Proves what the events pages say of a retry: it takes both a policy and a `retry: "later"` error. */
import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { createTestEvent } from "@relkit/testing";
import { defineError } from "relkit/functions";
import { idempotentConfirmation } from "../examples/events/idempotent-confirmation.function.js";
import { mailUnavailable } from "../examples/events/mail-unavailable.error.js";

// Without a manifest, an error is found by name when its `id` is the whole name.
const { data, message, retry } = mailUnavailable;
defineError({ id: "orders.mailUnavailable", data, message, retry });

const fetching = spyOn(globalThis, "fetch");
afterEach(() => fetching.mockReset());
afterAll(() => fetching.mockRestore());

/** Delivers one event to the page's function, and again a second later. */
async function deliverOnce(target: object = {}, policy: object = {}) {
  const event = await createTestEvent({
    eventId: "orders.created",
    version: 1,
    target: { ...idempotentConfirmation, ...target } as never,
    retry: { ...idempotentConfirmation.retry, jitter: "none", ...policy } as never,
  });
  try {
    await event.publish({ orderId: "ord_1042" });
    const [first] = await event.drain();
    await event.clock.advance(1_000);
    return { first, second: await event.runNext() };
  } finally {
    await event.close();
  }
}

test("a declared error with retry later is tried again, with the same key", async () => {
  fetching.mockRejectedValueOnce(new Error("offline"));
  fetching.mockResolvedValueOnce(new Response());
  const { first, second } = await deliverOnce();
  expect(first).toMatchObject({ state: "delayed", attempt: 1 });
  expect(second).toMatchObject({ state: "completed", attempt: 2 });

  const keys = fetching.mock.calls.map(([, init]) =>
    new Headers(init?.headers).get("idempotency-key"),
  );
  expect(keys[0]).toStartWith("confirmation:");
  expect(keys[1]).toBe(keys[0]!);
});

test("any other throw ends the delivery after its first try", async () => {
  const handler = async () => {
    throw new Error("offline");
  };
  const { first, second } = await deliverOnce({ handler });
  expect(first).toMatchObject({ state: "dead-lettered", attempt: 1 });
  expect(second).toBeUndefined();
});

test("a function without a retry policy gets one try", async () => {
  fetching.mockRejectedValue(new Error("offline"));
  const { first } = await deliverOnce({}, { maxAttempts: 1 });
  expect(first).toMatchObject({ state: "dead-lettered", attempt: 1 });
});
