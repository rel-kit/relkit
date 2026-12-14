/** Checks that updateStatus publishes one status event on the order's partition. */
import { expect, test } from "bun:test";
import { invokeFunction } from "@relkit/testing";
import { updateStatus } from "../../src/services/orders/functions/update-status.function.js";

test("publishes the new status on the order's channel partition", async () => {
  const published: unknown[] = [];
  const orderStatus = {
    trigger: async (params: unknown, event: string, payload: unknown) => {
      published.push({ params, event, payload });
      return { accepted: true, eventId: "event-1" };
    },
  };
  const result = await invokeFunction(
    updateStatus,
    { orderId: "order-1", status: "packed" },
    { clients: { channels: { orders: { status: orderStatus } } } },
  );
  expect(result).toEqual({ orderId: "order-1", status: "packed", eventId: "event-1" });
  expect(published).toEqual([
    {
      params: { orderId: "order-1" },
      event: "statusChanged",
      payload: { orderId: "order-1", status: "packed" },
    },
  ]);
});

test("rejects an unknown status before it publishes", async () => {
  const orderStatus = {
    trigger: async () => {
      throw new Error("The channel must not be triggered");
    },
  };
  await expect(
    invokeFunction(
      updateStatus,
      { orderId: "order-1", status: "lost" as "packed" },
      { clients: { channels: { orders: { status: orderStatus } } } },
    ),
  ).rejects.toThrow("Input validation failed");
});
