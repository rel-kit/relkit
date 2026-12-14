/** Checks that startExport triggers the export job once and rejects an empty export. */
import { expect, test } from "bun:test";
import { invokeFunction } from "@relkit/testing";
import { startExport } from "../../src/services/orders/functions/start-export.function.js";

test("triggers the export job and returns its run ID", async () => {
  const triggered: unknown[] = [];
  const exportOrders = {
    trigger: async (input: unknown) => {
      triggered.push(input);
      return { accepted: true, runId: "run-1" };
    },
  };
  const result = await invokeFunction(
    startExport,
    { orderIds: ["order-1", "order-2"] },
    { clients: { jobs: { orders: { exportOrders } } } },
  );
  expect(result).toEqual({ runId: "run-1" });
  expect(triggered).toEqual([{ orderIds: ["order-1", "order-2"] }]);
});

test("rejects an empty export before it triggers the job", async () => {
  const exportOrders = {
    trigger: async () => {
      throw new Error("The job must not be triggered");
    },
  };
  await expect(
    invokeFunction(
      startExport,
      { orderIds: [] },
      { clients: { jobs: { orders: { exportOrders } } } },
    ),
  ).rejects.toThrow("Input validation failed");
});
