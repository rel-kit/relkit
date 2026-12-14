/** Checks export-orders.task through the supported public RelKit APIs. */
import { expect, test } from "bun:test";
import { exportOrders } from "@app/services/orders/tasks/export-orders.task.js";

test("declares a durable export task", () => {
  expect(exportOrders.version).toBe("1");
  expect(exportOrders.execution).toBe("durable");
});
