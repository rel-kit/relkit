/** Demonstrates a durable export task by logging the count and returning the requested order count. */
import { defineTask } from "relkit/tasks";
import { z } from "zod";

const exportOrders = defineTask({
  id: "orders.export-orders",
  version: "1",
  execution: "durable",
  input: z.object({ orderIds: z.array(z.string()) }),
  output: z.object({ exported: z.number().int().nonnegative() }),
  handler: async ({ orderIds }, context) => {
    context.log.info("fake order export", { count: orderIds.length });
    return { exported: orderIds.length };
  },
});

export default exportOrders;
